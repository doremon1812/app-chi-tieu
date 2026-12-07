import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { Category, TransactionType } from '../types';
import { getTypeColor } from '../constants/theme';
import { TYPE_LABEL } from '../constants/defaults';
import { createCategory, deleteCategory, updateCategoriesOrder, updateCategory } from '../db/database';
import KeyboardDoneButton from './KeyboardDoneButton';
import { impactLight, selection } from '../utils/haptics';

const TYPES: TransactionType[] = ['expense', 'income', 'transfer'];

interface IconChoice {
  name: string;
  color: string;
}

const ICON_GROUPS: { title: string; items: IconChoice[] }[] = [
  {
    title: 'Ăn uống',
    items: [
      { name: 'restaurant', color: '#EF4444' },
      { name: 'cafe', color: '#EA580C' },
      { name: 'basket', color: '#F43F5E' },
      { name: 'fast-food', color: '#F97316' },
      { name: 'pizza', color: '#F59E0B' },
      { name: 'ice-cream', color: '#EC4899' },
      { name: 'beer', color: '#D97706' },
      { name: 'wine', color: '#BE185D' },
      { name: 'nutrition', color: '#16A34A' },
      { name: 'pint', color: '#B45309' },
    ],
  },
  {
    title: 'Đi lại & Du lịch',
    items: [
      { name: 'car', color: '#3B82F6' },
      { name: 'car-sport', color: '#F59E0B' },
      { name: 'bus', color: '#2563EB' },
      { name: 'bicycle', color: '#0EA5E9' },
      { name: 'train', color: '#6366F1' },
      { name: 'airplane', color: '#0284C7' },
      { name: 'boat', color: '#06B6D4' },
      { name: 'business', color: '#8B5CF6' },
      { name: 'bed', color: '#A855F7' },
      { name: 'map', color: '#10B981' },
      { name: 'compass', color: '#14B8A6' },
    ],
  },
  {
    title: 'Nhà cửa & Hóa đơn',
    items: [
      { name: 'home', color: '#F97316' },
      { name: 'receipt', color: '#3B82F6' },
      { name: 'flash', color: '#F59E0B' },
      { name: 'phone-portrait', color: '#06B6D4' },
      { name: 'wifi', color: '#14B8A6' },
      { name: 'water', color: '#3B82F6' },
      { name: 'flame', color: '#EA580C' },
      { name: 'key', color: '#D97706' },
      { name: 'bulb', color: '#EAB308' },
      { name: 'tv', color: '#6366F1' },
      { name: 'hammer', color: '#78716C' },
    ],
  },
  {
    title: 'Mua sắm & Làm đẹp',
    items: [
      { name: 'bag-handle', color: '#F59E0B' },
      { name: 'cart', color: '#EC4899' },
      { name: 'shirt', color: '#F97316' },
      { name: 'sparkles', color: '#EC4899' },
      { name: 'cut', color: '#A855F7' },
      { name: 'glasses', color: '#3B82F6' },
      { name: 'watch', color: '#6366F1' },
      { name: 'diamond', color: '#0EA5E9' },
      { name: 'pricetag', color: '#F43F5E' },
    ],
  },
  {
    title: 'Sức khỏe & Thể thao',
    items: [
      { name: 'medkit', color: '#EF4444' },
      { name: 'football', color: '#16A34A' },
      { name: 'barbell', color: '#22C55E' },
      { name: 'shield-checkmark', color: '#8B5CF6' },
      { name: 'fitness', color: '#059669' },
      { name: 'basketball', color: '#EA580C' },
      { name: 'tennisball', color: '#84CC16' },
      { name: 'bandage', color: '#F97316' },
      { name: 'heart', color: '#F43F5E' },
      { name: 'pulse', color: '#E11D48' },
    ],
  },
  {
    title: 'Giải trí & Học tập',
    items: [
      { name: 'game-controller', color: '#6366F1' },
      { name: 'dice', color: '#8B5CF6' },
      { name: 'film', color: '#A855F7' },
      { name: 'book', color: '#7C3AED' },
      { name: 'school', color: '#3B82F6' },
      { name: 'calendar', color: '#A855F7' },
      { name: 'musical-notes', color: '#EC4899' },
      { name: 'headset', color: '#0EA5E9' },
      { name: 'ticket', color: '#F59E0B' },
      { name: 'camera', color: '#14B8A6' },
      { name: 'library', color: '#2563EB' },
    ],
  },
  {
    title: 'Gia đình & Xã hội',
    items: [
      { name: 'people', color: '#16A34A' },
      { name: 'happy', color: '#EC4899' },
      { name: 'paw', color: '#F97316' },
      { name: 'gift', color: '#F59E0B' },
      { name: 'heart-circle', color: '#F43F5E' },
      { name: 'balloon', color: '#E11D48' },
      { name: 'flower', color: '#EC4899' },
      { name: 'rose', color: '#F43F5E' },
      { name: 'chatbubbles', color: '#0EA5E9' },
    ],
  },
  {
    title: 'Thu nhập & Tài chính',
    items: [
      { name: 'wallet', color: '#10B981' },
      { name: 'gift', color: '#8B5CF6' },
      { name: 'trophy', color: '#EF4444' },
      { name: 'storefront', color: '#3B82F6' },
      { name: 'laptop', color: '#16A34A' },
      { name: 'save', color: '#14B8A6' },
      { name: 'briefcase', color: '#059669' },
      { name: 'cash', color: '#22C55E' },
      { name: 'card', color: '#2563EB' },
      { name: 'swap-horizontal', color: '#0EA5E9' },
      { name: 'trending-up', color: '#8B5CF6' },
      { name: 'stats-chart', color: '#6366F1' },
    ],
  },
  {
    title: 'Khác',
    items: [
      { name: 'ellipsis-horizontal', color: '#10B981' },
      { name: 'build', color: '#3B82F6' },
      { name: 'construct', color: '#64748B' },
      { name: 'star', color: '#F59E0B' },
      { name: 'flag', color: '#EF4444' },
      { name: 'bookmark', color: '#6366F1' },
      { name: 'cloud', color: '#0EA5E9' },
      { name: 'time', color: '#8B5CF6' },
      { name: 'cube', color: '#78716C' },
    ],
  },
];

const TYPE_ICON: Record<TransactionType, string> = {
  expense: 'arrow-down-outline',
  income: 'arrow-up-outline',
  transfer: 'swap-horizontal-outline',
};

export default function CategoriesModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { categories, refreshAll, theme } = useApp();
  const insets = useSafeAreaInsets();
  const typeColor = getTypeColor(theme);

  const [catType, setCatType] = useState<TransactionType>('expense');
  const [formOpen, setFormOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);

  // Form thêm / sửa danh mục
  const [newType, setNewType] = useState<TransactionType>('expense');
  const [newName, setNewName] = useState('');
  const [selectedIcon, setSelectedIcon] = useState<IconChoice>(ICON_GROUPS[0].items[0]);

  // Drag-to-reorder state
  const [orderedList, setOrderedList] = useState<Category[]>(() =>
    categories.filter((c) => c.type === 'expense'),
  );
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const orderedListRef = useRef<Category[]>(orderedList);
  const initialOrderRef = useRef<number[]>([]);
  const draggingRef = useRef(false);
  const dragIndexRef = useRef(-1);
  const anchorYRef = useRef(0);
  const touchPageYRef = useRef(0);
  const rowHeightRef = useRef(59);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const responderActiveRef = useRef(false);
  const suppressPressRef = useRef(false);
  const dragY = useRef(new Animated.Value(0)).current;
  const dragScale = useRef(new Animated.Value(1)).current;

  const isDragging = draggingId !== null;

  useEffect(() => {
    if (draggingRef.current) return;
    const filtered = categories.filter((c) => c.type === catType);
    setOrderedList(filtered);
    orderedListRef.current = filtered;
  }, [categories, catType]);

  const clearLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearLongPressTimer(), [clearLongPressTimer]);

  const activateDrag = useCallback(
    (index: number, pageY: number) => {
      const list = orderedListRef.current;
      if (list.length <= 1 || index < 0 || index >= list.length) return;
      clearLongPressTimer();
      draggingRef.current = true;
      suppressPressRef.current = true;
      dragIndexRef.current = index;
      anchorYRef.current = pageY;
      initialOrderRef.current = list.map((c) => c.id);
      dragY.setValue(0);
      Animated.spring(dragScale, {
        toValue: 1.02,
        useNativeDriver: true,
        speed: 30,
        bounciness: 0,
      }).start();
      impactLight();
      setDraggingId(list[index].id);
    },
    [clearLongPressTimer, dragScale, dragY],
  );

  const finishDrag = useCallback(async () => {
    clearLongPressTimer();
    if (!draggingRef.current) return;
    draggingRef.current = false;
    responderActiveRef.current = false;
    dragIndexRef.current = -1;
    dragY.setValue(0);
    Animated.spring(dragScale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 30,
      bounciness: 0,
    }).start();
    setDraggingId(null);

    const finalIds = orderedListRef.current.map((c) => c.id);
    const prevIds = initialOrderRef.current;
    const changed =
      finalIds.length === prevIds.length &&
      finalIds.some((id, idx) => id !== prevIds[idx]);

    setTimeout(() => {
      suppressPressRef.current = false;
    }, 120);

    if (changed) {
      await updateCategoriesOrder(finalIds);
      await refreshAll();
    }
  }, [clearLongPressTimer, dragScale, dragY, refreshAll]);

  const finishDragRef = useRef(finishDrag);
  finishDragRef.current = finishDrag;

  const handleDragMove = useCallback(
    (pageY: number) => {
      if (!draggingRef.current) return;
      const rowH = rowHeightRef.current || 59;
      let list = orderedListRef.current;
      let curIdx = dragIndexRef.current;
      if (curIdx < 0 || curIdx >= list.length) return;

      let offset = pageY - anchorYRef.current;
      let swapped = false;

      while (offset >= rowH * 0.5 && curIdx < list.length - 1) {
        if (!swapped) list = [...list];
        const tmp = list[curIdx];
        list[curIdx] = list[curIdx + 1];
        list[curIdx + 1] = tmp;
        curIdx += 1;
        anchorYRef.current += rowH;
        offset = pageY - anchorYRef.current;
        swapped = true;
      }

      while (offset <= -rowH * 0.5 && curIdx > 0) {
        if (!swapped) list = [...list];
        const tmp = list[curIdx];
        list[curIdx] = list[curIdx - 1];
        list[curIdx - 1] = tmp;
        curIdx -= 1;
        anchorYRef.current -= rowH;
        offset = pageY - anchorYRef.current;
        swapped = true;
      }

      const minOffset = curIdx === 0 ? -rowH * 0.35 : -rowH * 0.8;
      const maxOffset = curIdx === list.length - 1 ? rowH * 0.35 : rowH * 0.8;
      const clamped = Math.max(minOffset, Math.min(maxOffset, offset));
      dragY.setValue(clamped);

      if (swapped) {
        dragIndexRef.current = curIdx;
        orderedListRef.current = list;
        setOrderedList(list);
        selection();
      }
    },
    [dragY],
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => draggingRef.current,
        onStartShouldSetPanResponderCapture: () => false,
        onMoveShouldSetPanResponder: () => draggingRef.current,
        onMoveShouldSetPanResponderCapture: (_, gestureState) => {
          if (draggingRef.current) {
            responderActiveRef.current = true;
            return true;
          }
          if (
            longPressTimerRef.current &&
            (Math.abs(gestureState.dy) > 8 || Math.abs(gestureState.dx) > 8)
          ) {
            clearLongPressTimer();
          }
          return false;
        },
        onPanResponderGrant: () => {
          responderActiveRef.current = true;
        },
        onPanResponderMove: (evt) => {
          handleDragMove(evt.nativeEvent.pageY);
        },
        onPanResponderRelease: () => {
          void finishDragRef.current();
        },
        onPanResponderTerminate: () => {
          void finishDragRef.current();
        },
        onPanResponderTerminationRequest: () => false,
      }),
    [clearLongPressTimer, handleDragMove],
  );

  const openAdd = () => {
    setEditingCat(null);
    setNewType(catType);
    setNewName('');
    setSelectedIcon(
      catType === 'income'
        ? ICON_GROUPS[7].items[0]
        : catType === 'transfer'
          ? ICON_GROUPS[7].items[9]
          : ICON_GROUPS[0].items[0],
    );
    setFormOpen(true);
  };

  const openEdit = (c: Category) => {
    if (draggingRef.current || suppressPressRef.current) return;
    setEditingCat(c);
    setNewType(c.type);
    setNewName(c.name);
    setSelectedIcon({ name: c.icon, color: c.color });
    setFormOpen(true);
  };

  const saveCategory = async () => {
    const trimmed = newName.trim();
    if (!trimmed) {
      Alert.alert('Thiếu tên danh mục', 'Vui lòng nhập tên danh mục.');
      return;
    }
    const payload = {
      name: trimmed,
      type: newType,
      icon: selectedIcon.name,
      color: selectedIcon.color,
    };
    if (editingCat) {
      await updateCategory(editingCat.id, payload);
    } else {
      await createCategory(payload);
    }
    setCatType(newType);
    setFormOpen(false);
    setEditingCat(null);
    await refreshAll();
  };

  const delCat = (id: number, name: string) => {
    if (draggingRef.current) return;
    Alert.alert('Xóa danh mục', `Xóa "${name}"? Giao dịch cũ vẫn được giữ lại.`, [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: async () => {
          await deleteCategory(id);
          await refreshAll();
        },
      },
    ]);
  };

  const handleClose = () => {
    clearLongPressTimer();
    draggingRef.current = false;
    responderActiveRef.current = false;
    setDraggingId(null);
    setFormOpen(false);
    setEditingCat(null);
    onClose();
  };

  const accent = typeColor[newType];

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={handleClose}>
      <View
        style={{
          flex: 1,
          backgroundColor: theme.bg,
          paddingTop: Math.max(insets.top, 16),
          paddingBottom: insets.bottom,
        }}
      >
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {formOpen ? (
            /* Form Thêm / Sửa danh mục theo mẫu */
            <>
              <View style={{ alignItems: 'center', paddingTop: 4, paddingBottom: 6 }}>
                <View style={{ width: 38, height: 4, borderRadius: 2, backgroundColor: theme.border }} />
              </View>

              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingHorizontal: 16,
                  paddingVertical: 10,
                }}
              >
                <TouchableOpacity
                  onPress={() => { setFormOpen(false); setEditingCat(null); }}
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
                  }}
                >
                  <Ionicons name="chevron-back" size={20} color={theme.text} />
                </TouchableOpacity>
                <Text style={{ fontSize: 18, fontWeight: '800', color: theme.text }}>
                  {editingCat ? 'Sửa danh mục' : 'Thêm danh mục'}
                </Text>
                <TouchableOpacity
                  onPress={saveCategory}
                  style={{
                    backgroundColor: accent,
                    paddingHorizontal: 16,
                    paddingVertical: 8,
                    borderRadius: 14,
                  }}
                >
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>Lưu</Text>
                </TouchableOpacity>
              </View>

              <ScrollView
                contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 96 }}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="interactive"
                automaticallyAdjustKeyboardInsets
                showsVerticalScrollIndicator={false}
              >
                {/* Segmented chọn loại: Chi tiêu / Thu nhập / Phân loại CT */}
                <View
                  style={{
                    flexDirection: 'row',
                    backgroundColor: theme.card,
                    borderRadius: 16,
                    padding: 4,
                    marginTop: 8,
                    borderWidth: 1,
                    borderColor: theme.border,
                  }}
                >
                  {TYPES.map((t) => {
                    const active = newType === t;
                    return (
                      <TouchableOpacity
                        key={t}
                        onPress={() => setNewType(t)}
                        activeOpacity={0.75}
                        style={{
                          flex: 1,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          paddingVertical: 11,
                          borderRadius: 12,
                          backgroundColor: active ? typeColor[t] : 'transparent',
                        }}
                      >
                        <Ionicons
                          name={TYPE_ICON[t] as any}
                          size={15}
                          color={active ? '#fff' : theme.textSecondary}
                          style={{ marginRight: 5 }}
                        />
                        <Text
                          style={{
                            fontWeight: '700',
                            fontSize: 12,
                            color: active ? '#fff' : theme.textSecondary,
                          }}
                          numberOfLines={1}
                        >
                          {t === 'transfer' ? 'Phân loại CT' : TYPE_LABEL[t]}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Tên danh mục */}
                <Text style={{ fontSize: 14, fontWeight: '700', color: theme.text, marginTop: 20, marginBottom: 8 }}>
                  Tên danh mục
                </Text>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    backgroundColor: theme.card,
                    borderRadius: 16,
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    borderWidth: 1,
                    borderColor: theme.border,
                  }}
                >
                  <View
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 11,
                      backgroundColor: selectedIcon.color + '22',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginRight: 10,
                    }}
                  >
                    <Ionicons name={selectedIcon.name as any} size={18} color={selectedIcon.color} />
                  </View>
                  <TextInput
                    value={newName}
                    onChangeText={setNewName}
                    maxLength={30}
                    placeholder="VD: Cà phê, Thú cưng..."
                    placeholderTextColor={theme.textSecondary}
                    style={{ flex: 1, fontSize: 15, color: theme.text, paddingVertical: 4 }}
                  />
                </View>
                <Text style={{ fontSize: 11, color: theme.textSecondary, textAlign: 'right', marginTop: 4 }}>
                  {newName.length}/30
                </Text>

                {/* Biểu tượng phân theo nhóm */}
                <Text style={{ fontSize: 14, fontWeight: '700', color: theme.text, marginTop: 10, marginBottom: 4 }}>
                  Biểu tượng
                </Text>

                {ICON_GROUPS.map((group) => (
                  <View key={group.title} style={{ marginTop: 14 }}>
                    <Text style={{ fontSize: 12, fontWeight: '600', color: theme.textSecondary, marginBottom: 10 }}>
                      {group.title}
                    </Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                      {group.items.map((item) => {
                        const isSelected = selectedIcon.name === item.name && selectedIcon.color === item.color;
                        return (
                          <TouchableOpacity
                            key={`${group.title}-${item.name}`}
                            onPress={() => setSelectedIcon(item)}
                            activeOpacity={0.75}
                            style={{
                              width: 50,
                              height: 50,
                              borderRadius: 15,
                              backgroundColor: item.color + '24',
                              alignItems: 'center',
                              justifyContent: 'center',
                              borderWidth: isSelected ? 2.5 : 1,
                              borderColor: isSelected ? item.color : 'transparent',
                            }}
                          >
                            <Ionicons name={item.name as any} size={23} color={item.color} />
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                ))}

                <TouchableOpacity
                  onPress={saveCategory}
                  activeOpacity={0.85}
                  style={{
                    backgroundColor: accent,
                    borderRadius: 18,
                    paddingVertical: 15,
                    alignItems: 'center',
                    marginTop: 26,
                  }}
                >
                  <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>
                    {editingCat ? 'Cập nhật danh mục' : 'Thêm danh mục'}
                  </Text>
                </TouchableOpacity>
              </ScrollView>
            </>
          ) : (
            /* Danh sách danh mục */
            <>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingHorizontal: 16,
                  paddingVertical: 10,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <TouchableOpacity
                    onPress={handleClose}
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
                  <Text style={{ fontSize: 20, fontWeight: '800', color: theme.text }}>Quản lý danh mục</Text>
                </View>
              </View>

              <ScrollView
                scrollEnabled={!isDragging}
                onScrollBeginDrag={clearLongPressTimer}
                contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40 }}
              >
                <View
                  style={{
                    backgroundColor: theme.card,
                    borderRadius: 22,
                    padding: 16,
                    borderWidth: 1,
                    borderColor: theme.border,
                  }}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      backgroundColor: theme.cardSoft,
                      borderRadius: 14,
                      padding: 4,
                      marginBottom: 10,
                      borderWidth: 1,
                      borderColor: theme.border,
                    }}
                  >
                    {TYPES.map((t) => (
                      <TouchableOpacity
                        key={t}
                        onPress={() => {
                          clearLongPressTimer();
                          setCatType(t);
                        }}
                        style={{
                          flex: 1,
                          paddingVertical: 8,
                          borderRadius: 10,
                          alignItems: 'center',
                          backgroundColor: catType === t ? theme.card : 'transparent',
                        }}
                      >
                        <Text
                          style={{
                            fontWeight: '700',
                            fontSize: 12,
                            color: catType === t ? theme.primary : theme.textSecondary,
                          }}
                        >
                          {t === 'transfer' ? 'Phân loại CT' : TYPE_LABEL[t]}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {orderedList.length > 1 && (
                    <Text
                      style={{
                        fontSize: 12,
                        color: theme.textSecondary,
                        marginBottom: 6,
                        textAlign: 'center',
                      }}
                    >
                      Giữ đè danh mục để kéo đổi vị trí
                    </Text>
                  )}

                  {orderedList.length === 0 ? (
                    <Text
                      style={{
                        textAlign: 'center',
                        color: theme.textSecondary,
                        paddingVertical: 20,
                        fontSize: 13,
                      }}
                    >
                      Chưa có danh mục nào
                    </Text>
                  ) : (
                    <View {...panResponder.panHandlers}>
                      {orderedList.map((c, idx) => {
                        const isDraggingThis = draggingId === c.id;
                        return (
                          <Animated.View
                            key={c.id}
                            onLayout={
                              idx === 0
                                ? (e) => {
                                    const h = e.nativeEvent.layout.height;
                                    if (h > 20) rowHeightRef.current = h;
                                  }
                                : undefined
                            }
                            style={{
                              zIndex: isDraggingThis ? 10 : 1,
                              elevation: isDraggingThis ? 6 : 0,
                              backgroundColor: isDraggingThis ? theme.cardSoft : theme.card,
                              borderRadius: isDraggingThis ? 14 : 0,
                              borderWidth: 1,
                              borderColor: isDraggingThis ? theme.primary + '55' : 'transparent',
                              shadowColor: '#000',
                              shadowOpacity: isDraggingThis ? 0.14 : 0,
                              shadowRadius: isDraggingThis ? 8 : 0,
                              shadowOffset: { width: 0, height: isDraggingThis ? 4 : 0 },
                              transform: isDraggingThis
                                ? [{ translateY: dragY }, { scale: dragScale }]
                                : [{ translateY: 0 }, { scale: 1 }],
                            }}
                          >
                            {idx > 0 && !isDraggingThis && (
                              <View style={{ height: 1, backgroundColor: theme.border, marginLeft: 48 }} />
                            )}
                            <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10 }}>
                              <TouchableOpacity
                                onPress={() => openEdit(c)}
                                onPressIn={(e) => {
                                  suppressPressRef.current = false;
                                  if (orderedListRef.current.length <= 1) return;
                                  touchPageYRef.current = e.nativeEvent.pageY;
                                  clearLongPressTimer();
                                  longPressTimerRef.current = setTimeout(() => {
                                    activateDrag(idx, touchPageYRef.current);
                                  }, 220);
                                }}
                                onPressOut={() => {
                                  clearLongPressTimer();
                                  if (draggingRef.current && !responderActiveRef.current) {
                                    void finishDrag();
                                  }
                                }}
                                activeOpacity={0.65}
                                style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}
                              >
                                <View
                                  style={{
                                    width: 38,
                                    height: 38,
                                    borderRadius: 12,
                                    backgroundColor: c.color + '20',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    marginRight: 12,
                                  }}
                                >
                                  <Ionicons name={c.icon as any} size={18} color={c.color} />
                                </View>
                                <Text style={{ flex: 1, color: theme.text, fontWeight: '600', fontSize: 15 }}>
                                  {c.name}
                                </Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                onPress={() => delCat(c.id, c.name)}
                                hitSlop={10}
                                style={{ paddingLeft: 10, paddingRight: orderedList.length > 1 ? 6 : 0 }}
                              >
                                <Ionicons name="trash-outline" size={18} color={theme.expense} />
                              </TouchableOpacity>
                              {orderedList.length > 1 && (
                                <View
                                  onTouchStart={(e) => {
                                    activateDrag(idx, e.nativeEvent.pageY);
                                  }}
                                  onTouchEnd={() => {
                                    if (draggingRef.current && !responderActiveRef.current) {
                                      void finishDrag();
                                    }
                                  }}
                                  onTouchCancel={() => {
                                    if (draggingRef.current && !responderActiveRef.current) {
                                      void finishDrag();
                                    }
                                  }}
                                  style={{
                                    paddingLeft: 6,
                                    paddingVertical: 6,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                  }}
                                >
                                  <Ionicons
                                    name="reorder-three-outline"
                                    size={20}
                                    color={isDraggingThis ? theme.primary : theme.textSecondary}
                                  />
                                </View>
                              )}
                            </View>
                          </Animated.View>
                        );
                      })}
                    </View>
                  )}
                </View>

                {/* Banner to Thêm danh mục mới nằm ngay dưới danh sách */}
                <TouchableOpacity
                  onPress={openAdd}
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
                  <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 16 }}>Thêm danh mục mới</Text>
                </TouchableOpacity>
              </ScrollView>
            </>
          )}
        </KeyboardAvoidingView>
        <KeyboardDoneButton accentColor={accent} />
      </View>
    </Modal>
  );
}
