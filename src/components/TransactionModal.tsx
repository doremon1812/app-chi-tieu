import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert, KeyboardAvoidingView, Modal, Platform, ScrollView, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { TransactionType } from '../types';
import { getTypeColor } from '../constants/theme';
import { TYPE_LABEL } from '../constants/defaults';
import {
  formatVND, getNowTimeHHMM, getTodayISO, isValidISODate, isValidTimeHHMM, parseAmountInput, shiftDateISO,
} from '../utils/format';
import { parseNotificationText } from '../utils/txParser';
import { createTransaction, deleteTransaction, updateTransaction } from '../db/database';

const TYPES: TransactionType[] = ['expense', 'income', 'transfer'];
const QUICK = [10_000, 50_000, 100_000, 500_000];

export default function TransactionModal() {
  const { txModal, closeTxModal, wallets, categories, refreshAll, theme } = useApp();
  const { visible, editing, initialType, prefill } = txModal;
  const typeColor = getTypeColor(theme);

  const [type, setType] = useState<TransactionType>('expense');
  const [amountText, setAmountText] = useState('');
  const [feeText, setFeeText] = useState('');
  const [walletId, setWalletId] = useState<number | null>(null);
  const [toWalletId, setToWalletId] = useState<number | null>(null);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [time, setTime] = useState(getNowTimeHHMM());
  const [showPaste, setShowPaste] = useState(false);
  const [pasteText, setPasteText] = useState('');

  useEffect(() => {
    if (!visible) return;
    setShowPaste(false);
    setPasteText('');
    if (editing) {
      setType(editing.type);
      setAmountText(String(editing.amount));
      setFeeText(editing.fee ? String(editing.fee) : '');
      setWalletId(editing.wallet_id);
      setToWalletId(editing.to_wallet_id);
      setCategoryId(editing.category_id);
      setNote(editing.note);
      setDate(editing.date);
      setTime(editing.time || getNowTimeHHMM());
    } else if (prefill) {
      setType(prefill.type);
      setAmountText(prefill.amount ? String(prefill.amount) : '');
      setFeeText('');
      setWalletId(prefill.wallet_id ?? wallets[0]?.id ?? null);
      setToWalletId(wallets[1]?.id ?? null);
      setCategoryId(prefill.category_id);
      setNote(prefill.note);
      setDate(prefill.date || getTodayISO());
      setTime(prefill.time || getNowTimeHHMM());
    } else {
      setType(initialType);
      setAmountText('');
      setFeeText('');
      setWalletId(wallets[0]?.id ?? null);
      setToWalletId(wallets[1]?.id ?? null);
      setCategoryId(null);
      setNote('');
      setDate(getTodayISO());
      setTime(getNowTimeHHMM());
    }
  }, [visible, editing, initialType, prefill, wallets]);

  const applyPaste = () => {
    if (!pasteText.trim()) return;
    const p = parseNotificationText(pasteText, wallets, categories);
    setType(p.type);
    if (p.amount) setAmountText(String(p.amount));
    if (p.wallet_id != null) setWalletId(p.wallet_id);
    if (p.category_id != null) setCategoryId(p.category_id);
    if (p.note) setNote(p.note);
    if (p.date) setDate(p.date);
    if (p.time) setTime(p.time);
    setShowPaste(false);
    setPasteText('');
  };

  const cats = useMemo(() => categories.filter((c) => c.type === type), [categories, type]);
  const amount = parseAmountInput(amountText);

  const chip = (active: boolean, color = theme.primary) => ({
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, marginRight: 8, marginBottom: 8,
    backgroundColor: active ? color : theme.card, borderWidth: 1, borderColor: active ? color : theme.border,
  });
  const chipText = (active: boolean) => ({ color: active ? '#fff' : theme.text, fontWeight: '600' as const, fontSize: 13 });
  const label = { color: theme.textSecondary, fontSize: 12, marginTop: 14, marginBottom: 6, fontWeight: '700' as const };
  const input = {
    backgroundColor: theme.card, borderRadius: 14, padding: 13, fontSize: 16,
    color: theme.text, borderWidth: 1, borderColor: theme.border,
  };

  const changeType = (t: TransactionType) => {
    setType(t);
    setCategoryId(null);
  };

  const save = async () => {
    if (amount <= 0) return Alert.alert('Thiếu số tiền', 'Vui lòng nhập số tiền lớn hơn 0.');
    if (walletId == null) return Alert.alert('Thiếu ví', 'Vui lòng chọn ví.');
    if (!isValidISODate(date)) return Alert.alert('Ngày không hợp lệ', 'Nhập ngày theo dạng YYYY-MM-DD.');
    const trimmedTime = time.trim();
    const finalTime = trimmedTime ? trimmedTime : getNowTimeHHMM();
    if (!isValidTimeHHMM(finalTime)) return Alert.alert('Giờ không hợp lệ', 'Nhập giờ theo dạng HH:MM (VD: 15:30).');
    if (type === 'transfer') {
      if (toWalletId == null) return Alert.alert('Thiếu ví đích', 'Vui lòng chọn ví nhận.');
      if (toWalletId === walletId) return Alert.alert('Ví không hợp lệ', 'Ví nguồn và ví nhận phải khác nhau.');
    }
    const payload = {
      type,
      amount,
      fee: type === 'transfer' ? parseAmountInput(feeText) : 0,
      wallet_id: walletId,
      to_wallet_id: type === 'transfer' ? toWalletId : null,
      category_id: categoryId,
      note: note.trim(),
      date,
      time: finalTime,
    };
    try {
      if (editing) await updateTransaction(editing.id, payload);
      else await createTransaction(payload);
      await refreshAll();
      closeTxModal();
    } catch (e: any) {
      Alert.alert('Lỗi', e?.message ?? String(e));
    }
  };

  const remove = () => {
    if (!editing) return;
    Alert.alert('Xóa giao dịch', 'Bạn chắc chắn muốn xóa giao dịch này?', [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa', style: 'destructive',
        onPress: async () => {
          await deleteTransaction(editing.id);
          await refreshAll();
          closeTxModal();
        },
      },
    ]);
  };

  const accent = typeColor[type];

  const WalletPicker = ({ value, onChange, exclude }: { value: number | null; onChange: (id: number) => void; exclude?: number | null }) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {wallets.filter((w) => w.id !== exclude).map((w) => (
        <TouchableOpacity key={w.id} style={chip(value === w.id, w.color)} onPress={() => onChange(w.id)}>
          <Text style={chipText(value === w.id)}>{w.name}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={closeTxModal}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: theme.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 }}>
          <TouchableOpacity onPress={closeTxModal} style={{ backgroundColor: theme.cardSoft, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 14 }}>
            <Text style={{ color: theme.primary, fontSize: 14, fontWeight: '700' }}>Hủy</Text>
          </TouchableOpacity>
          <Text style={{ fontWeight: '800', fontSize: 17, color: theme.text }}>{editing ? 'Sửa giao dịch ✨' : 'Giao dịch mới ✨'}</Text>
          <TouchableOpacity onPress={save} style={{ backgroundColor: theme.primary, paddingHorizontal: 16, paddingVertical: 7, borderRadius: 14 }}>
            <Text style={{ color: '#fff', fontSize: 14, fontWeight: '700' }}>Lưu</Text>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 0 }} keyboardShouldPersistTaps="handled">
          {!editing && (
            <View style={{ marginBottom: 12 }}>
              <TouchableOpacity
                onPress={() => setShowPaste((v) => !v)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: theme.primarySoft,
                  borderRadius: 14,
                  paddingVertical: 10,
                  paddingHorizontal: 12,
                }}
              >
                <Ionicons name="sparkles" size={16} color={theme.primary} />
                <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 13, marginLeft: 6 }}>
                  {showPaste ? 'Ẩn ô dán thông báo' : 'Dán thông báo MoMo / Ngân hàng để tự điền'}
                </Text>
              </TouchableOpacity>
              {showPaste && (
                <View style={{ marginTop: 8 }}>
                  <TextInput
                    value={pasteText}
                    onChangeText={setPasteText}
                    multiline
                    placeholder="Dán nội dung thông báo MoMo, VCB, MB, TCB... vào đây"
                    placeholderTextColor={theme.textSecondary}
                    style={[input, { minHeight: 74, textAlignVertical: 'top', fontSize: 14 }]}
                  />
                  <TouchableOpacity
                    onPress={applyPaste}
                    style={{ backgroundColor: theme.primary, borderRadius: 14, paddingVertical: 10, alignItems: 'center', marginTop: 8 }}
                  >
                    <Text style={{ color: '#fff', fontWeight: '700', fontSize: 14 }}>Phân tích & Tự điền</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}

          <View style={{ flexDirection: 'row', backgroundColor: theme.cardSoft, borderRadius: 16, padding: 4, borderWidth: 1, borderColor: theme.border }}>
            {TYPES.map((t) => (
              <TouchableOpacity
                key={t}
                onPress={() => changeType(t)}
                style={{ flex: 1, paddingVertical: 9, borderRadius: 12, alignItems: 'center', backgroundColor: type === t ? theme.card : 'transparent' }}
              >
                <Text style={{ fontWeight: '700', color: type === t ? typeColor[t] : theme.textSecondary }}>{TYPE_LABEL[t]}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={label}>SỐ TIỀN</Text>
          <TextInput
            value={amountText ? formatVND(amount).replace(' ₫', '') : ''}
            onChangeText={setAmountText}
            keyboardType="number-pad"
            placeholder="0"
            placeholderTextColor={theme.textSecondary}
            style={[input, { fontSize: 28, fontWeight: '800', color: accent }]}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
            {QUICK.map((q) => (
              <TouchableOpacity key={q} style={chip(false)} onPress={() => setAmountText(String(amount + q))}>
                <Text style={chipText(false)}>+{q >= 1000 ? `${q / 1000}k` : q}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={chip(false)} onPress={() => setAmountText('')}>
              <Text style={chipText(false)}>Xóa</Text>
            </TouchableOpacity>
          </View>

          <Text style={label}>{type === 'transfer' ? 'TỪ VÍ' : 'VÍ / TÀI KHOẢN'}</Text>
          <WalletPicker value={walletId} onChange={setWalletId} />

          {type === 'transfer' && (
            <>
              <Text style={label}>ĐẾN VÍ</Text>
              <WalletPicker value={toWalletId} onChange={setToWalletId} exclude={walletId} />
              <Text style={label}>PHÍ CHUYỂN TIỀN (nếu có)</Text>
              <TextInput
                value={feeText ? formatVND(parseAmountInput(feeText)).replace(' ₫', '') : ''}
                onChangeText={setFeeText}
                keyboardType="number-pad"
                placeholder="0"
                placeholderTextColor={theme.textSecondary}
                style={input}
              />
            </>
          )}

          <Text style={label}>{type === 'transfer' ? 'PHÂN LOẠI CHUYỂN TIỀN' : 'DANH MỤC'}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {cats.map((c) => (
              <TouchableOpacity key={c.id} style={[chip(categoryId === c.id, c.color), { flexDirection: 'row', alignItems: 'center' }]} onPress={() => setCategoryId(c.id)}>
                <Ionicons name={c.icon as any} size={14} color={categoryId === c.id ? '#fff' : c.color} style={{ marginRight: 6 }} />
                <Text style={chipText(categoryId === c.id)}>{c.name}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={label}>NGÀY & GIỜ</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            <TouchableOpacity style={chip(date === getTodayISO())} onPress={() => setDate(getTodayISO())}><Text style={chipText(date === getTodayISO())}>Hôm nay</Text></TouchableOpacity>
            <TouchableOpacity style={chip(date === shiftDateISO(getTodayISO(), -1))} onPress={() => setDate(shiftDateISO(getTodayISO(), -1))}><Text style={chipText(date === shiftDateISO(getTodayISO(), -1))}>Hôm qua</Text></TouchableOpacity>
            <TouchableOpacity style={chip(false)} onPress={() => isValidISODate(date) && setDate(shiftDateISO(date, -1))}><Text style={chipText(false)}>-1 ngày</Text></TouchableOpacity>
            <TouchableOpacity style={chip(false)} onPress={() => isValidISODate(date) && setDate(shiftDateISO(date, 1))}><Text style={chipText(false)}>+1 ngày</Text></TouchableOpacity>
            <TouchableOpacity style={chip(false)} onPress={() => setTime(getNowTimeHHMM())}><Text style={chipText(false)}>Bây giờ</Text></TouchableOpacity>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TextInput
              value={date}
              onChangeText={setDate}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={theme.textSecondary}
              autoCapitalize="none"
              style={[input, { flex: 1.4 }]}
            />
            <TextInput
              value={time}
              onChangeText={setTime}
              placeholder="HH:MM"
              placeholderTextColor={theme.textSecondary}
              autoCapitalize="none"
              style={[input, { flex: 1, textAlign: 'center' }]}
            />
          </View>

          <Text style={label}>GHI CHÚ</Text>
          <TextInput value={note} onChangeText={setNote} placeholder="Ghi chú (tuỳ chọn)" placeholderTextColor={theme.textSecondary} style={input} />

          <TouchableOpacity onPress={save} style={{ backgroundColor: accent, borderRadius: 18, padding: 15, alignItems: 'center', marginTop: 24 }}>
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>{editing ? 'Cập nhật' : 'Lưu giao dịch'}</Text>
          </TouchableOpacity>
          {editing && (
            <TouchableOpacity onPress={remove} style={{ padding: 15, alignItems: 'center', marginTop: 8 }}>
              <Text style={{ color: theme.expense, fontWeight: '700' }}>Xóa giao dịch</Text>
            </TouchableOpacity>
          )}
          <View style={{ height: 40 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
