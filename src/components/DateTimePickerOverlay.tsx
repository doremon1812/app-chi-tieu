import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { daysInMonth, getTodayISO, isValidISODate, isValidTimeHHMM } from '../utils/format';

const pad2 = (n: number) => String(n).padStart(2, '0');
const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const DOW_SHORT = ['CN', 'Th 2', 'Th 3', 'Th 4', 'Th 5', 'Th 6', 'Th 7'];
const HOURS = Array.from({ length: 24 }, (_, i) => pad2(i));
const MINUTES = Array.from({ length: 60 }, (_, i) => pad2(i));
const ITEM_H = 44;

function formatPickerHeaderDate(iso: string): string {
  if (!isValidISODate(iso)) return iso;
  const [y, m, d] = iso.split('-').map(Number);
  const dow = new Date(y, m - 1, d).getDay();
  return `${DOW_SHORT[dow]}, ${d} thg ${m}`;
}

function parseManualDate(input: string): string | null {
  const s = input.trim();
  if (isValidISODate(s)) return s;
  const m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (m) {
    const iso = `${m[3]}-${pad2(Number(m[2]))}-${pad2(Number(m[1]))}`;
    if (isValidISODate(iso)) return iso;
  }
  return null;
}

function WheelColumn({
  data,
  selectedIndex,
  onSelectIndex,
  textColor,
  mutedColor,
}: {
  data: string[];
  selectedIndex: number;
  onSelectIndex: (idx: number) => void;
  textColor: string;
  mutedColor: string;
}) {
  const listRef = useRef<FlatList<string>>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      listRef.current?.scrollToOffset({ offset: selectedIndex * ITEM_H, animated: false });
    }, 30);
    return () => clearTimeout(timer);
  }, []);

  const handleScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const idx = Math.max(0, Math.min(data.length - 1, Math.round(e.nativeEvent.contentOffset.y / ITEM_H)));
    if (idx !== selectedIndex) onSelectIndex(idx);
  };

  return (
    <FlatList
      ref={listRef}
      data={data}
      keyExtractor={(item) => item}
      showsVerticalScrollIndicator={false}
      snapToInterval={ITEM_H}
      decelerationRate="fast"
      bounces={false}
      nestedScrollEnabled
      getItemLayout={(_, index) => ({ length: ITEM_H, offset: ITEM_H * index, index })}
      contentContainerStyle={{ paddingVertical: ITEM_H * 2 }}
      style={{ height: ITEM_H * 5, width: 76 }}
      onMomentumScrollEnd={handleScrollEnd}
      onScrollEndDrag={handleScrollEnd}
      renderItem={({ item, index }) => {
        const active = index === selectedIndex;
        return (
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => {
              onSelectIndex(index);
              listRef.current?.scrollToOffset({ offset: index * ITEM_H, animated: true });
            }}
            style={{ height: ITEM_H, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text
              style={{
                fontSize: active ? 24 : 17,
                fontWeight: active ? '800' : '500',
                color: active ? textColor : mutedColor,
                opacity: active ? 1 : 0.45,
              }}
            >
              {item}
            </Text>
          </TouchableOpacity>
        );
      }}
    />
  );
}

interface Props {
  visible: boolean;
  initialStep: 'date' | 'time';
  date: string;
  time: string;
  accent: string;
  onCancel: () => void;
  onConfirm: (nextDate: string, nextTime: string) => void;
}

export default function DateTimePickerOverlay({
  visible,
  initialStep,
  date,
  time,
  accent,
  onCancel,
  onConfirm,
}: Props) {
  const { theme } = useApp();
  const [step, setStep] = useState<'date' | 'time'>(initialStep);
  const [tempDate, setTempDate] = useState(date);
  const [viewYear, setViewYear] = useState(2026);
  const [viewMonth, setViewMonth] = useState(12);
  const [manualDateMode, setManualDateMode] = useState(false);
  const [manualDateText, setManualDateText] = useState('');

  const [hourIdx, setHourIdx] = useState(0);
  const [minIdx, setMinIdx] = useState(0);
  const [manualTimeMode, setManualTimeMode] = useState(false);
  const [manualTimeText, setManualTimeText] = useState('');

  useEffect(() => {
    if (!visible) return;
    Keyboard.dismiss();
    const validDate = isValidISODate(date) ? date : getTodayISO();
    const [y, m] = validDate.split('-').map(Number);
    setStep(initialStep);
    setTempDate(validDate);
    setViewYear(y);
    setViewMonth(m);
    setManualDateMode(false);
    setManualDateText(validDate);

    const validTime = isValidTimeHHMM(time) ? time : '00:00';
    const [hh, mm] = validTime.split(':').map(Number);
    setHourIdx(hh);
    setMinIdx(mm);
    setManualTimeMode(false);
    setManualTimeText(validTime);
  }, [visible, initialStep, date, time]);

  const calendarCells = useMemo(() => {
    const mk = `${viewYear}-${pad2(viewMonth)}`;
    const total = daysInMonth(mk);
    const firstDow = new Date(viewYear, viewMonth - 1, 1).getDay();
    const offset = (firstDow + 6) % 7; // Monday = 0, Sunday = 6
    const cells: (number | null)[] = Array(offset).fill(null);
    for (let d = 1; d <= total; d++) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [viewYear, viewMonth]);

  if (!visible) return null;

  const todayISO = getTodayISO();

  const shiftViewMonth = (delta: number) => {
    const dt = new Date(viewYear, viewMonth - 1 + delta, 1);
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth() + 1);
  };

  const confirmDateStep = () => {
    let chosen = tempDate;
    if (manualDateMode) {
      const parsed = parseManualDate(manualDateText);
      if (!parsed) {
        Alert.alert('Ngày không hợp lệ', 'Nhập theo dạng DD/MM/YYYY hoặc YYYY-MM-DD (VD: 01/12/2026).');
        return;
      }
      chosen = parsed;
      setTempDate(parsed);
    }
    setStep('time');
  };

  const confirmTimeStep = () => {
    let chosenTime = `${HOURS[hourIdx]}:${MINUTES[minIdx]}`;
    if (manualTimeMode) {
      const s = manualTimeText.trim();
      if (!isValidTimeHHMM(s)) {
        Alert.alert('Giờ không hợp lệ', 'Nhập giờ theo dạng HH:MM (VD: 10:45).');
        return;
      }
      chosenTime = s;
    }
    onConfirm(tempDate, chosenTime);
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0,0,0,0.55)',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        zIndex: 100,
      }}
    >
      <View
        style={{
          width: '100%',
          maxWidth: 360,
          backgroundColor: theme.card,
          borderRadius: 26,
          overflow: 'hidden',
          borderWidth: 1,
          borderColor: theme.border,
        }}
      >
        {step === 'date' ? (
          <>
            {/* Header giống Hình 2 */}
            <View
              style={{
                paddingHorizontal: 22,
                paddingTop: 18,
                paddingBottom: 14,
                borderBottomWidth: 1,
                borderBottomColor: theme.border,
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '600', color: theme.textSecondary }}>
                Chọn ngày giao dịch
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
                <Text style={{ fontSize: 28, fontWeight: '700', color: theme.text }}>
                  {formatPickerHeaderDate(tempDate)}
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    if (!manualDateMode) setManualDateText(tempDate);
                    setManualDateMode((v) => !v);
                  }}
                  hitSlop={10}
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 12,
                    backgroundColor: manualDateMode ? accent + '22' : 'transparent',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons
                    name={manualDateMode ? 'calendar-outline' : 'pencil-outline'}
                    size={20}
                    color={manualDateMode ? accent : theme.textSecondary}
                  />
                </TouchableOpacity>
              </View>
            </View>

            {manualDateMode ? (
              <View style={{ padding: 20 }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textSecondary, marginBottom: 8 }}>
                  NHẬP NGÀY (DD/MM/YYYY hoặc YYYY-MM-DD)
                </Text>
                <TextInput
                  value={manualDateText}
                  onChangeText={setManualDateText}
                  placeholder="01/12/2026"
                  placeholderTextColor={theme.textSecondary}
                  autoCapitalize="none"
                  autoFocus
                  style={{
                    backgroundColor: theme.bg,
                    borderRadius: 14,
                    padding: 14,
                    fontSize: 16,
                    color: theme.text,
                    borderWidth: 1,
                    borderColor: accent,
                  }}
                />
              </View>
            ) : (
              <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8 }}>
                {/* Thanh tháng */}
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6, marginBottom: 14 }}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: theme.text }}>
                    tháng {viewMonth} năm {viewYear}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                    <TouchableOpacity onPress={() => shiftViewMonth(-1)} hitSlop={10}>
                      <Ionicons name="chevron-back" size={20} color={theme.textSecondary} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => shiftViewMonth(1)} hitSlop={10}>
                      <Ionicons name="chevron-forward" size={20} color={theme.textSecondary} />
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Thứ trong tuần */}
                <View style={{ flexDirection: 'row', marginBottom: 6 }}>
                  {WEEKDAYS.map((w) => (
                    <Text
                      key={w}
                      style={{
                        width: `${100 / 7}%`,
                        textAlign: 'center',
                        fontSize: 12,
                        fontWeight: '700',
                        color: theme.textSecondary,
                      }}
                    >
                      {w}
                    </Text>
                  ))}
                </View>

                {/* Lưới ngày */}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                  {calendarCells.map((dayNum, idx) => {
                    if (dayNum == null) {
                      return <View key={`e-${idx}`} style={{ width: `${100 / 7}%`, height: 40 }} />;
                    }
                    const iso = `${viewYear}-${pad2(viewMonth)}-${pad2(dayNum)}`;
                    const isSelected = iso === tempDate;
                    const isToday = iso === todayISO;
                    return (
                      <TouchableOpacity
                        key={iso}
                        onPress={() => setTempDate(iso)}
                        activeOpacity={0.7}
                        style={{
                          width: `${100 / 7}%`,
                          height: 40,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <View
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: 17,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: isSelected ? accent : 'transparent',
                            borderWidth: !isSelected && isToday ? 1.5 : 0,
                            borderColor: accent,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 14,
                              fontWeight: isSelected || isToday ? '800' : '500',
                              color: isSelected ? '#fff' : isToday ? accent : theme.text,
                            }}
                          >
                            {dayNum}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Footer Hủy / OK */}
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 20, paddingVertical: 14, gap: 22 }}>
              <TouchableOpacity onPress={onCancel} hitSlop={8}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: accent }}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={confirmDateStep} hitSlop={8}>
                <Text style={{ fontSize: 14, fontWeight: '800', color: accent }}>OK</Text>
              </TouchableOpacity>
            </View>
          </>
        ) : (
          /* Bước 2: Chọn giờ kiểu con lăn Đồng hồ iPhone */
          <>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: 20,
                paddingTop: 18,
                paddingBottom: 14,
                borderBottomWidth: 1,
                borderBottomColor: theme.border,
              }}
            >
              <View>
                <Text style={{ fontSize: 12, fontWeight: '600', color: theme.textSecondary }}>
                  {formatPickerHeaderDate(tempDate)}
                </Text>
                <Text style={{ fontSize: 20, fontWeight: '800', color: theme.text, marginTop: 2 }}>
                  Chọn giờ
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <TouchableOpacity
                  onPress={() => setStep('date')}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 10,
                    backgroundColor: theme.cardSoft,
                  }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textSecondary }}>Đổi ngày</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    if (!manualTimeMode) setManualTimeText(`${HOURS[hourIdx]}:${MINUTES[minIdx]}`);
                    setManualTimeMode((v) => !v);
                  }}
                  hitSlop={10}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    backgroundColor: manualTimeMode ? accent + '22' : theme.cardSoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons
                    name={manualTimeMode ? 'time-outline' : 'keypad-outline'}
                    size={18}
                    color={manualTimeMode ? accent : theme.textSecondary}
                  />
                </TouchableOpacity>
              </View>
            </View>

            {manualTimeMode ? (
              <View style={{ padding: 22 }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textSecondary, marginBottom: 8 }}>
                  NHẬP GIỜ (HH:MM)
                </Text>
                <TextInput
                  value={manualTimeText}
                  onChangeText={setManualTimeText}
                  placeholder="10:45"
                  placeholderTextColor={theme.textSecondary}
                  keyboardType="numbers-and-punctuation"
                  autoFocus
                  style={{
                    backgroundColor: theme.bg,
                    borderRadius: 14,
                    padding: 14,
                    fontSize: 22,
                    fontWeight: '800',
                    textAlign: 'center',
                    color: theme.text,
                    borderWidth: 1,
                    borderColor: accent,
                  }}
                />
              </View>
            ) : (
              <View style={{ paddingVertical: 14, alignItems: 'center', justifyContent: 'center' }}>
                {/* Thanh highlight ở giữa giống đồng hồ iPhone */}
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left: 26,
                    right: 26,
                    top: 14 + ITEM_H * 2,
                    height: ITEM_H,
                    borderRadius: 14,
                    backgroundColor: theme.cardSoft,
                    borderWidth: 1,
                    borderColor: theme.border,
                  }}
                />
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                  <WheelColumn
                    data={HOURS}
                    selectedIndex={hourIdx}
                    onSelectIndex={setHourIdx}
                    textColor={theme.text}
                    mutedColor={theme.textSecondary}
                  />
                  <Text style={{ fontSize: 24, fontWeight: '800', color: theme.text, marginHorizontal: 8 }}>:</Text>
                  <WheelColumn
                    data={MINUTES}
                    selectedIndex={minIdx}
                    onSelectIndex={setMinIdx}
                    textColor={theme.text}
                    mutedColor={theme.textSecondary}
                  />
                </View>
              </View>
            )}

            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 20, paddingVertical: 14, gap: 22 }}>
              <TouchableOpacity onPress={onCancel} hitSlop={8}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: accent }}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={confirmTimeStep} hitSlop={8}>
                <Text style={{ fontSize: 14, fontWeight: '800', color: accent }}>OK</Text>
              </TouchableOpacity>
            </View>
          </>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}
