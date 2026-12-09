import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { TransactionType } from '../types';
import { getTypeColor } from '../constants/theme';
import { TYPE_LABEL } from '../constants/defaults';
import {
  formatVND, getNowTimeHHMM, getTodayISO, isValidISODate, isValidTimeHHMM, parseAmountInput,
} from '../utils/format';
import { parseNotificationText, scanReceiptImageBase64 } from '../utils/txParser';
import { getCurrentLocation, openInGoogleMaps } from '../utils/location';
import { notificationSuccess, selection } from '../utils/haptics';
import { createTransaction, deleteTransaction, updateTransaction } from '../db/database';
import DateTimePickerOverlay from './DateTimePickerOverlay';
import KeyboardDoneButton from './KeyboardDoneButton';
import LocationPickerModal from './LocationPickerModal';

const TYPES: TransactionType[] = ['expense', 'income', 'transfer'];
const QUICK = [1_000, 2_000, 5_000, 10_000, 20_000, 50_000, 100_000, 200_000, 500_000];

export default function TransactionModal() {
  const { txModal, closeTxModal, wallets, categories, learnedHints, refreshAll, theme } = useApp();
  const { visible, editing, initialType, prefill } = txModal;
  const typeColor = getTypeColor(theme);

  const [viewMode, setViewMode] = useState(false);
  const [type, setType] = useState<TransactionType>('expense');
  const [amountText, setAmountText] = useState('');
  const [feeText, setFeeText] = useState('');
  const [walletId, setWalletId] = useState<number | null>(null);
  const [toWalletId, setToWalletId] = useState<number | null>(null);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [time, setTime] = useState(getNowTimeHHMM());
  const [locationName, setLocationName] = useState('');
  const [locationLat, setLocationLat] = useState<number | null>(null);
  const [locationLng, setLocationLng] = useState<number | null>(null);
  const [locating, setLocating] = useState(false);
  const [showPaste, setShowPaste] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pickerStep, setPickerStep] = useState<'date' | 'time' | null>(null);
  const [mapPickerOpen, setMapPickerOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const amountInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const locationTouchedRef = useRef(false);

  useEffect(() => {
    if (!visible || editing || prefill) return;
    const t = setTimeout(() => amountInputRef.current?.focus(), 260);
    return () => clearTimeout(t);
  }, [visible, editing, prefill]);

  useEffect(() => {
    if (!visible) return;
    setShowPaste(false);
    setPasteText('');
    setPickerStep(null);
    setMapPickerOpen(false);
    locationTouchedRef.current = false;
    if (editing) {
      setViewMode(true);
      setType(editing.type);
      setAmountText(String(editing.amount));
      setFeeText(editing.fee ? String(editing.fee) : '');
      setWalletId(editing.wallet_id);
      setToWalletId(editing.to_wallet_id);
      setCategoryId(editing.category_id);
      setNote(editing.note);
      setDate(editing.date);
      setTime(editing.time || getNowTimeHHMM());
      setLocationName(editing.location_name ?? '');
      setLocationLat(editing.location_lat ?? null);
      setLocationLng(editing.location_lng ?? null);
      setLocating(false);
    } else if (prefill) {
      setViewMode(false);
      setType(prefill.type);
      setAmountText(prefill.amount ? String(prefill.amount) : '');
      setFeeText('');
      setWalletId(prefill.wallet_id ?? wallets[0]?.id ?? null);
      setToWalletId(wallets[1]?.id ?? null);
      setCategoryId(prefill.category_id);
      setNote(prefill.note);
      setDate(prefill.date || getTodayISO());
      setTime(prefill.time || getNowTimeHHMM());
      setLocationName('');
      setLocationLat(null);
      setLocationLng(null);
    } else {
      setViewMode(false);
      setType(initialType);
      setAmountText('');
      setFeeText('');
      setWalletId(wallets[0]?.id ?? null);
      setToWalletId(wallets[1]?.id ?? null);
      setCategoryId(null);
      setNote('');
      setDate(getTodayISO());
      setTime(getNowTimeHHMM());
      setLocationName('');
      setLocationLat(null);
      setLocationLng(null);
    }
  }, [visible, editing, initialType, prefill, wallets]);

  useEffect(() => {
    if (!visible || editing) {
      setLocating(false);
      return;
    }
    let cancelled = false;
    setLocating(true);
    getCurrentLocation(4500)
      .then((loc) => {
        if (cancelled || locationTouchedRef.current || !loc) return;
        setLocationName(loc.name);
        setLocationLat(loc.lat);
        setLocationLng(loc.lng);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLocating(false);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, editing]);

  const refreshLocation = async () => {
    if (locating) return;
    Keyboard.dismiss();
    selection();
    locationTouchedRef.current = false;
    setLocating(true);
    try {
      const loc = await getCurrentLocation(6000);
      if (loc && !locationTouchedRef.current) {
        setLocationName(loc.name);
        setLocationLat(loc.lat);
        setLocationLng(loc.lng);
      }
    } catch {
      // ignore location errors
    } finally {
      setLocating(false);
    }
  };

  const applyParsedResult = (rawText: string) => {
    const p = parseNotificationText(rawText, wallets, categories, { learnedHints });
    setType(p.type);
    if (p.amount) setAmountText(String(p.amount));
    if (p.wallet_id != null) setWalletId(p.wallet_id);
    if (p.category_id != null) setCategoryId(p.category_id);
    if (p.note) setNote(p.note);
    if (p.date) setDate(p.date);
    if (p.time) setTime(p.time);
    return p;
  };

  const applyPaste = () => {
    if (!pasteText.trim()) return;
    applyParsedResult(pasteText);
    setShowPaste(false);
    setPasteText('');
    setPickerStep(null);
  };

  const runReceiptScan = async (source: 'camera' | 'library') => {
    Keyboard.dismiss();
    try {
      const perm = source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          source === 'camera' ? 'Cần quyền Camera' : 'Cần quyền Thư viện ảnh',
          'Vui lòng cấp quyền trong Cài đặt iPhone để quét hóa đơn.',
        );
        return;
      }
      const res = source === 'camera'
        ? await ImagePicker.launchCameraAsync({ base64: true, quality: 0.5 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], base64: true, quality: 0.5 });

      if (res.canceled || !res.assets || res.assets.length === 0) return;
      const asset = res.assets[0];
      if (!asset.base64) {
        Alert.alert('Không đọc được ảnh', 'Vui lòng thử chụp lại rõ hơn.');
        return;
      }

      setScanning(true);
      const ocrText = await scanReceiptImageBase64(asset.base64, asset.mimeType || 'image/jpeg');
      if (!ocrText) {
        Alert.alert('Không thấy chữ trên ảnh', 'Hãy chụp rõ phần số tiền trên hóa đơn và thử lại.');
        return;
      }
      const parsed = applyParsedResult(ocrText);
      if (!parsed.amount) {
        Alert.alert('Chưa nhận diện được số tiền', 'Đã điền ghi chú từ ảnh, bạn vui lòng nhập thêm số tiền.');
      }
    } catch (e: any) {
      Alert.alert('Lỗi quét hóa đơn', e?.message ?? String(e));
    } finally {
      setScanning(false);
    }
  };

  const openCameraScanner = () => {
    if (scanning) return;
    Keyboard.dismiss();
    Alert.alert('Quét hóa đơn tự động', 'Chọn nguồn ảnh để quét số tiền chi tiêu:', [
      { text: 'Chụp ảnh', onPress: () => runReceiptScan('camera') },
      { text: 'Chọn từ thư viện', onPress: () => runReceiptScan('library') },
      { text: 'Hủy', style: 'cancel' },
    ]);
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
    if (t !== type) selection();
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
      location_name: locationName.trim(),
      location_lat: locationLat,
      location_lng: locationLng,
    };
    try {
      if (editing) await updateTransaction(editing.id, payload);
      else await createTransaction(payload);
      notificationSuccess();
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
  const isViewMode = Boolean(editing && viewMode);

  const editingWallet = useMemo(
    () => (editing ? wallets.find((w) => w.id === editing.wallet_id) ?? null : null),
    [editing, wallets],
  );
  const editingToWallet = useMemo(
    () => (editing && editing.to_wallet_id != null ? wallets.find((w) => w.id === editing.to_wallet_id) ?? null : null),
    [editing, wallets],
  );
  const editingCategory = useMemo(
    () => (editing && editing.category_id != null ? categories.find((c) => c.id === editing.category_id) ?? null : null),
    [editing, categories],
  );

  const hasEditableLocation =
    (locationLat != null && locationLng != null) || locationName.trim().length > 0;

  const WalletPicker = ({ value, onChange, exclude }: { value: number | null; onChange: (id: number) => void; exclude?: number | null }) => {
    const list = wallets.filter((w) => w.id !== exclude);
    return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginHorizontal: -4 }}>
        {list.map((w) => {
          const active = value === w.id;
          return (
            <View key={w.id} style={{ width: '50%', padding: 4 }}>
              <TouchableOpacity
                onPress={() => onChange(w.id)}
                activeOpacity={0.75}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingVertical: 11,
                  paddingHorizontal: 10,
                  borderRadius: 16,
                  backgroundColor: active ? w.color : theme.card,
                  borderWidth: 1,
                  borderColor: active ? w.color : theme.border,
                }}
              >
                <Ionicons name={w.icon as any} size={15} color={active ? '#fff' : w.color} style={{ marginRight: 6 }} />
                <Text
                  style={{ color: active ? '#fff' : theme.text, fontWeight: '700', fontSize: 13 }}
                  numberOfLines={1}
                >
                  {w.name}
                </Text>
              </TouchableOpacity>
            </View>
          );
        })}
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={closeTxModal}>
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: theme.bg }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 56 : 0}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: 16,
            zIndex: 10,
          }}
        >
          <TouchableOpacity
            onPress={() => {
              Keyboard.dismiss();
              closeTxModal();
            }}
            hitSlop={12}
            style={{ backgroundColor: theme.cardSoft, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 14 }}
          >
            <Text style={{ color: theme.primary, fontSize: 14, fontWeight: '700' }}>
              {isViewMode ? 'Đóng' : 'Hủy'}
            </Text>
          </TouchableOpacity>
          <Text style={{ fontWeight: '800', fontSize: 17, color: theme.text }}>
            {isViewMode ? 'Chi tiết giao dịch' : editing ? 'Sửa giao dịch' : 'Giao dịch mới'}
          </Text>
          {isViewMode ? (
            <TouchableOpacity
              onPress={() => {
                selection();
                setViewMode(false);
              }}
              hitSlop={12}
              style={{ backgroundColor: theme.primary, paddingHorizontal: 16, paddingVertical: 7, borderRadius: 14 }}
            >
              <Text style={{ color: '#fff', fontSize: 14, fontWeight: '700' }}>Chỉnh sửa</Text>
            </TouchableOpacity>
          ) : editing ? (
            <TouchableOpacity
              onPress={() => {
                Keyboard.dismiss();
                save();
              }}
              hitSlop={12}
              style={{ backgroundColor: theme.primary, paddingHorizontal: 16, paddingVertical: 7, borderRadius: 14 }}
            >
              <Text style={{ color: '#fff', fontSize: 14, fontWeight: '700' }}>Lưu</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={openCameraScanner}
              disabled={scanning}
              hitSlop={12}
              style={{
                width: 40,
                height: 36,
                borderRadius: 14,
                backgroundColor: theme.primarySoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {scanning ? (
                <ActivityIndicator size="small" color={theme.primary} />
              ) : (
                <Ionicons name="camera-outline" size={22} color={theme.primary} />
              )}
            </TouchableOpacity>
          )}
        </View>

        {isViewMode && editing ? (
          (() => {
            const viewAccent = typeColor[editing.type];
            const amountPrefix = editing.type === 'expense' ? '-' : editing.type === 'income' ? '+' : '';
            const formattedDate = isValidISODate(editing.date)
              ? editing.date.split('-').reverse().join('/')
              : editing.date;
            const formattedDateTime = `${editing.time || '--:--'}, ${formattedDate}`;
            const hasCoords = editing.location_lat != null && editing.location_lng != null;
            const trimmedLocation = editing.location_name?.trim() || '';
            const hasLocation = hasCoords || trimmedLocation.length > 0;
            const displayLocation =
              trimmedLocation ||
              (hasCoords ? `${editing.location_lat!.toFixed(5)}, ${editing.location_lng!.toFixed(5)}` : 'Chưa có vị trí');
            const trimmedNote = editing.note?.trim() || '';
            const dividerStyle = { height: 1, backgroundColor: theme.border, marginLeft: 62 };

            return (
              <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 4 }}>
                <View
                  style={{
                    backgroundColor: theme.card,
                    borderRadius: 22,
                    paddingVertical: 22,
                    paddingHorizontal: 18,
                    alignItems: 'center',
                    borderWidth: 1,
                    borderColor: theme.border,
                    marginBottom: 14,
                  }}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      backgroundColor: viewAccent + '1A',
                      paddingHorizontal: 14,
                      paddingVertical: 6,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: viewAccent + '33',
                    }}
                  >
                    <View
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: 4,
                        backgroundColor: viewAccent,
                        marginRight: 7,
                      }}
                    />
                    <Text style={{ color: viewAccent, fontWeight: '700', fontSize: 13 }}>
                      {TYPE_LABEL[editing.type]}
                    </Text>
                  </View>
                  <Text
                    style={{
                      marginTop: 12,
                      fontSize: 32,
                      fontWeight: '800',
                      color: viewAccent,
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {amountPrefix}{formatVND(editing.amount)}
                  </Text>
                </View>

                <View
                  style={{
                    backgroundColor: theme.card,
                    borderRadius: 20,
                    borderWidth: 1,
                    borderColor: theme.border,
                    overflow: 'hidden',
                  }}
                >
                  {/* Ví / Tài khoản */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 }}>
                    <View
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 11,
                        backgroundColor: (editingWallet?.color || theme.primary) + '20',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginRight: 12,
                      }}
                    >
                      <Ionicons
                        name={(editingWallet?.icon || 'wallet-outline') as any}
                        size={18}
                        color={editingWallet?.color || theme.primary}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 12, fontWeight: '600', color: theme.textSecondary }}>
                        {editing.type === 'transfer' ? 'Chuyển ví' : 'Ví / Tài khoản'}
                      </Text>
                      <Text style={{ fontSize: 15, fontWeight: '700', color: theme.text, marginTop: 2 }}>
                        {editing.type === 'transfer'
                          ? `${editingWallet?.name ?? '—'} → ${editingToWallet?.name ?? '—'}`
                          : editingWallet?.name ?? '—'}
                      </Text>
                    </View>
                  </View>

                  {/* Phí chuyển (nếu có) */}
                  {editing.type === 'transfer' && editing.fee > 0 && (
                    <>
                      <View style={dividerStyle} />
                      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 }}>
                        <View
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: 11,
                            backgroundColor: theme.warning + '20',
                            alignItems: 'center',
                            justifyContent: 'center',
                            marginRight: 12,
                          }}
                        >
                          <Ionicons name="cash-outline" size={18} color={theme.warning} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 12, fontWeight: '600', color: theme.textSecondary }}>Phí chuyển</Text>
                          <Text
                            style={{
                              fontSize: 15,
                              fontWeight: '700',
                              color: theme.text,
                              marginTop: 2,
                              fontVariant: ['tabular-nums'],
                            }}
                          >
                            {formatVND(editing.fee)}
                          </Text>
                        </View>
                      </View>
                    </>
                  )}

                  {/* Danh mục */}
                  <View style={dividerStyle} />
                  <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 }}>
                    <View
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 11,
                        backgroundColor: (editingCategory?.color || theme.textSecondary) + '20',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginRight: 12,
                      }}
                    >
                      <Ionicons
                        name={(editingCategory?.icon || 'pricetag-outline') as any}
                        size={18}
                        color={editingCategory?.color || theme.textSecondary}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 12, fontWeight: '600', color: theme.textSecondary }}>Danh mục</Text>
                      <Text style={{ fontSize: 15, fontWeight: '700', color: theme.text, marginTop: 2 }}>
                        {editingCategory?.name ?? 'Chưa phân loại'}
                      </Text>
                    </View>
                  </View>

                  {/* Thời gian */}
                  <View style={dividerStyle} />
                  <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 }}>
                    <View
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 11,
                        backgroundColor: viewAccent + '1E',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginRight: 12,
                      }}
                    >
                      <Ionicons name="calendar-outline" size={18} color={viewAccent} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 12, fontWeight: '600', color: theme.textSecondary }}>Thời gian</Text>
                      <Text
                        style={{
                          fontSize: 15,
                          fontWeight: '700',
                          color: theme.text,
                          marginTop: 2,
                          fontVariant: ['tabular-nums'],
                        }}
                      >
                        {formattedDateTime}
                      </Text>
                    </View>
                  </View>

                  {/* Vị trí */}
                  <View style={dividerStyle} />
                  {hasLocation ? (
                    <TouchableOpacity
                      onPress={() => openInGoogleMaps(editing.location_lat, editing.location_lng, editing.location_name)}
                      activeOpacity={0.7}
                      style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 }}
                    >
                      <View
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 11,
                          backgroundColor: theme.primarySoft,
                          alignItems: 'center',
                          justifyContent: 'center',
                          marginRight: 12,
                        }}
                      >
                        <Ionicons name="location-outline" size={18} color={theme.primary} />
                      </View>
                      <View style={{ flex: 1, marginRight: 10 }}>
                        <Text style={{ fontSize: 12, fontWeight: '600', color: theme.textSecondary }}>Vị trí</Text>
                        <Text style={{ fontSize: 15, fontWeight: '700', color: theme.text, marginTop: 2 }} numberOfLines={2}>
                          {displayLocation}
                        </Text>
                      </View>
                      <View
                        style={{
                          backgroundColor: theme.primarySoft,
                          paddingHorizontal: 10,
                          paddingVertical: 6,
                          borderRadius: 10,
                        }}
                      >
                        <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '700' }}>Google Maps ↗</Text>
                      </View>
                    </TouchableOpacity>
                  ) : (
                    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 }}>
                      <View
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 11,
                          backgroundColor: theme.cardSoft,
                          alignItems: 'center',
                          justifyContent: 'center',
                          marginRight: 12,
                        }}
                      >
                        <Ionicons name="location-outline" size={18} color={theme.textSecondary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 12, fontWeight: '600', color: theme.textSecondary }}>Vị trí</Text>
                        <Text style={{ fontSize: 14, fontWeight: '500', color: theme.textSecondary, marginTop: 2 }}>
                          Chưa có vị trí
                        </Text>
                      </View>
                    </View>
                  )}

                  {/* Ghi chú */}
                  {trimmedNote.length > 0 && (
                    <>
                      <View style={dividerStyle} />
                      <View style={{ flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 16, paddingVertical: 14 }}>
                        <View
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: 11,
                            backgroundColor: theme.cardSoft,
                            alignItems: 'center',
                            justifyContent: 'center',
                            marginRight: 12,
                            marginTop: 1,
                          }}
                        >
                          <Ionicons name="document-text-outline" size={18} color={theme.textSecondary} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 12, fontWeight: '600', color: theme.textSecondary }}>Ghi chú</Text>
                          <Text style={{ fontSize: 15, fontWeight: '600', color: theme.text, marginTop: 2, lineHeight: 21 }}>
                            {trimmedNote}
                          </Text>
                        </View>
                      </View>
                    </>
                  )}
                </View>

                <TouchableOpacity
                  onPress={remove}
                  activeOpacity={0.7}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingVertical: 14,
                    marginTop: 18,
                  }}
                >
                  <Ionicons name="trash-outline" size={17} color={theme.expense} style={{ marginRight: 6 }} />
                  <Text style={{ color: theme.expense, fontWeight: '700', fontSize: 14 }}>Xóa giao dịch</Text>
                </TouchableOpacity>
                <View style={{ height: 48 }} />
              </ScrollView>
            );
          })()
        ) : (
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={{ padding: 16, paddingTop: 0 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          automaticallyAdjustKeyboardInsets
        >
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
            {TYPES.map((t) => {
              const isSelected = type === t;
              return (
                <TouchableOpacity
                  key={t}
                  onPress={() => changeType(t)}
                  style={{
                    flex: 1,
                    paddingVertical: 9,
                    borderRadius: 12,
                    alignItems: 'center',
                    backgroundColor: isSelected ? theme.card : 'transparent',
                    borderWidth: 1,
                    borderColor: isSelected ? typeColor[t] + '38' : 'transparent',
                  }}
                >
                  <Text style={{ fontWeight: '700', color: isSelected ? typeColor[t] : theme.textSecondary }}>{TYPE_LABEL[t]}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={label}>SỐ TIỀN</Text>
          <View
            style={[
              input,
              {
                flexDirection: 'row',
                alignItems: 'center',
                paddingVertical: 8,
                paddingHorizontal: 14,
                borderColor: amount > 0 ? accent + '55' : theme.border,
              },
            ]}
          >
            <TextInput
              ref={amountInputRef}
              value={amountText ? formatVND(amount).replace(' ₫', '') : ''}
              onChangeText={setAmountText}
              keyboardType="number-pad"
              placeholder="0"
              placeholderTextColor={theme.textSecondary}
              style={{
                flex: 1,
                minWidth: 0,
                width: '100%',
                fontSize: 28,
                fontWeight: '800',
                color: accent,
                paddingVertical: 4,
                fontVariant: ['tabular-nums'],
                ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null),
              }}
            />
            {amount > 0 && (
              <TouchableOpacity
                onPress={() => setAmountText('')}
                hitSlop={10}
                style={{ paddingLeft: 8 }}
              >
                <Ionicons name="close-circle" size={24} color={theme.textSecondary} />
              </TouchableOpacity>
            )}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10, marginHorizontal: -4 }}>
            {QUICK.map((q) => (
              <View key={q} style={{ width: '33.3333%', padding: 4 }}>
                <TouchableOpacity
                  onPress={() => {
                    selection();
                    setAmountText(String(amount + q));
                  }}
                  activeOpacity={0.7}
                  style={{
                    paddingVertical: 9,
                    borderRadius: 14,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: theme.card,
                    borderWidth: 1,
                    borderColor: theme.border,
                  }}
                >
                  <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 13, fontVariant: ['tabular-nums'] }}>
                    +{q / 1000}k
                  </Text>
                </TouchableOpacity>
              </View>
            ))}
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
                style={[input, { fontVariant: ['tabular-nums'] }]}
              />
            </>
          )}

          <Text style={label}>
            {type === 'transfer' ? 'PHÂN LOẠI CHUYỂN TIỀN' : type === 'income' ? 'DANH MỤC THU NHẬP' : 'DANH MỤC CHI TIÊU'}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>
            {cats.map((c) => {
              const selected = categoryId === c.id;
              return (
                <TouchableOpacity
                  key={c.id}
                  onPress={() => setCategoryId(c.id)}
                  activeOpacity={0.75}
                  style={{ width: '25%', alignItems: 'center', marginBottom: 14, paddingHorizontal: 4 }}
                >
                  <View
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: 18,
                      backgroundColor: c.color + '24',
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderWidth: selected ? 2.5 : 1,
                      borderColor: selected ? c.color : 'transparent',
                    }}
                  >
                    <Ionicons name={c.icon as any} size={26} color={c.color} />
                  </View>
                  <Text
                    style={{
                      marginTop: 6,
                      fontSize: 12,
                      fontWeight: selected ? '700' : '500',
                      color: selected ? c.color : theme.text,
                      textAlign: 'center',
                    }}
                    numberOfLines={1}
                  >
                    {c.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity
            onPress={() => {
              Keyboard.dismiss();
              setPickerStep('date');
            }}
            activeOpacity={0.7}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: theme.card,
              borderRadius: 16,
              paddingHorizontal: 16,
              paddingVertical: 15,
              marginTop: 10,
              borderWidth: 1,
              borderColor: theme.border,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons name="calendar-outline" size={20} color={accent} style={{ marginRight: 12 }} />
              <Text style={{ fontSize: 15, fontWeight: '600', color: theme.text }}>Thời gian</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: theme.text, marginRight: 6 }}>
                {time || getNowTimeHHMM()}, {isValidISODate(date) ? date.split('-').reverse().join('/') : date}
              </Text>
              <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} />
            </View>
          </TouchableOpacity>

          <Text style={label}>VỊ TRÍ</Text>
          <TouchableOpacity
            onPress={() => {
              Keyboard.dismiss();
              setMapPickerOpen(true);
            }}
            activeOpacity={0.75}
            style={[
              input,
              {
                flexDirection: 'row',
                alignItems: 'center',
                paddingVertical: 11,
                paddingHorizontal: 12,
              },
            ]}
          >
            <Ionicons name="location-outline" size={20} color={theme.primary} style={{ marginRight: 10 }} />
            <View style={{ flex: 1, marginRight: 8 }}>
              <Text
                style={{
                  fontSize: 15,
                  fontWeight: locationName ? '600' : '500',
                  color: locationName ? theme.text : theme.textSecondary,
                }}
                numberOfLines={2}
              >
                {locationName || (locating ? 'Đang lấy vị trí hiện tại...' : 'Chọn vị trí trên bản đồ')}
              </Text>
              <Text style={{ fontSize: 11, color: theme.primary, fontWeight: '600', marginTop: 2 }}>
                Chạm để chọn trên bản đồ
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              {locationName.length > 0 && (
                <TouchableOpacity
                  onPress={() => {
                    locationTouchedRef.current = true;
                    setLocationName('');
                    setLocationLat(null);
                    setLocationLng(null);
                  }}
                  hitSlop={8}
                  style={{ padding: 4 }}
                >
                  <Ionicons name="close-circle" size={19} color={theme.textSecondary} />
                </TouchableOpacity>
              )}
              <TouchableOpacity
                onPress={refreshLocation}
                disabled={locating}
                hitSlop={8}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 10,
                  backgroundColor: theme.cardSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginLeft: 4,
                }}
              >
                {locating ? (
                  <ActivityIndicator size="small" color={theme.primary} />
                ) : (
                  <Ionicons name="locate-outline" size={18} color={theme.primary} />
                )}
              </TouchableOpacity>
              <Ionicons name="chevron-forward" size={18} color={theme.textSecondary} style={{ marginLeft: 4 }} />
            </View>
          </TouchableOpacity>

          <Text style={label}>GHI CHÚ</Text>
          <TextInput
            value={note}
            onChangeText={setNote}
            onFocus={() => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 140)}
            placeholder="Ghi chú (tuỳ chọn)"
            placeholderTextColor={theme.textSecondary}
            style={input}
          />

          <TouchableOpacity onPress={save} style={{ backgroundColor: accent, borderRadius: 18, padding: 15, alignItems: 'center', marginTop: 24 }}>
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>{editing ? 'Cập nhật' : 'Lưu giao dịch'}</Text>
          </TouchableOpacity>
          {editing && (
            <TouchableOpacity onPress={remove} style={{ padding: 15, alignItems: 'center', marginTop: 8 }}>
              <Text style={{ color: theme.expense, fontWeight: '700' }}>Xóa giao dịch</Text>
            </TouchableOpacity>
          )}
          <View style={{ height: 96 }} />
        </ScrollView>
        )}
        {!isViewMode && (
          <>
            <DateTimePickerOverlay
              visible={pickerStep !== null}
              initialStep={pickerStep ?? 'date'}
              date={date}
              time={time || getNowTimeHHMM()}
              accent={accent}
              onCancel={() => {
                Keyboard.dismiss();
                setPickerStep(null);
              }}
              onConfirm={(nextDate, nextTime) => {
                Keyboard.dismiss();
                setDate(nextDate);
                setTime(nextTime);
                setPickerStep(null);
              }}
            />
            <LocationPickerModal
              visible={mapPickerOpen}
              initialLat={locationLat}
              initialLng={locationLng}
              initialName={locationName}
              onClose={() => setMapPickerOpen(false)}
              onConfirm={(loc) => {
                locationTouchedRef.current = true;
                setLocationName(loc.name);
                setLocationLat(loc.lat);
                setLocationLng(loc.lng);
                setMapPickerOpen(false);
              }}
            />
            <KeyboardDoneButton accentColor={accent} />
          </>
        )}
      </KeyboardAvoidingView>
    </Modal>
  );
}
