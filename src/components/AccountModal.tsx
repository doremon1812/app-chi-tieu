import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { File, Paths } from 'expo-file-system';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { colorPalette } from '../constants/theme';

const AVATAR_ICONS = [
  'person', 'happy', 'paw', 'sparkles', 'rocket', 'heart',
  'star', 'planet', 'cafe', 'game-controller', 'musical-notes', 'wallet',
];

export default function AccountModal() {
  const { accountModalOpen, closeAccountModal, profile, updateProfile, theme } = useApp();
  const insets = useSafeAreaInsets();

  const [name, setName] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [avatarIcon, setAvatarIcon] = useState('person');
  const [avatarColor, setAvatarColor] = useState('#3B82F6');

  useEffect(() => {
    if (!accountModalOpen) return;
    setName(profile.name);
    setEditingName(false);
    setAvatarMenuOpen(false);
    setAvatarUri(profile.avatarUri);
    setAvatarIcon(profile.avatarIcon);
    setAvatarColor(profile.avatarColor);
  }, [accountModalOpen, profile]);

  const persist = (overrides?: Partial<{ name: string; avatarUri: string | null; avatarIcon: string; avatarColor: string }>) => {
    const next = {
      name: (overrides?.name ?? name).trim(),
      avatarUri: overrides && 'avatarUri' in overrides ? overrides.avatarUri ?? null : avatarUri,
      avatarIcon: overrides?.avatarIcon ?? avatarIcon,
      avatarColor: overrides?.avatarColor ?? avatarColor,
    };
    updateProfile(next).catch(() => {});
  };

  const commitName = () => {
    const trimmed = name.trim();
    setName(trimmed);
    setEditingName(false);
    persist({ name: trimmed });
  };

  const savePickedAsset = (uri: string) => {
    const extMatch = uri.match(/\.(jpg|jpeg|png|webp|heic)$/i);
    const ext = extMatch ? extMatch[1].toLowerCase() : 'jpg';
    const src = new File(uri);
    const dest = new File(Paths.document, `user-avatar-${Date.now()}.${ext}`);
    src.copy(dest);
    setAvatarUri(dest.uri);
    persist({ avatarUri: dest.uri });
  };

  const pickAvatarImage = async () => {
    setAvatarMenuOpen(false);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Cần quyền truy cập ảnh', 'Vui lòng cho phép Sổ Chi Tiêu truy cập Thư viện ảnh trong Cài đặt iPhone.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (res.canceled || !res.assets || res.assets.length === 0) return;
      savePickedAsset(res.assets[0].uri);
    } catch (e: any) {
      Alert.alert('Không chọn được ảnh', e?.message ?? String(e));
    }
  };

  const takeAvatarPhoto = async () => {
    setAvatarMenuOpen(false);
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Cần quyền truy cập Camera', 'Vui lòng cho phép Sổ Chi Tiêu sử dụng Camera trong Cài đặt iPhone.');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (res.canceled || !res.assets || res.assets.length === 0) return;
      savePickedAsset(res.assets[0].uri);
    } catch (e: any) {
      Alert.alert('Không chụp được ảnh', e?.message ?? String(e));
    }
  };

  const removeAvatarImage = () => {
    setAvatarMenuOpen(false);
    setAvatarUri(null);
    persist({ avatarUri: null });
  };

  const selectIcon = (ic: string) => {
    setAvatarUri(null);
    setAvatarIcon(ic);
    persist({ avatarUri: null, avatarIcon: ic });
  };

  const selectColor = (c: string) => {
    setAvatarColor(c);
    persist({ avatarColor: c });
  };

  const handleClose = () => {
    if (editingName) commitName();
    closeAccountModal();
  };

  return (
    <Modal visible={accountModalOpen} animationType="slide" presentationStyle="fullScreen" onRequestClose={handleClose}>
      <View
        style={{
          flex: 1,
          backgroundColor: theme.bg,
          paddingTop: Math.max(insets.top, 16),
          paddingBottom: insets.bottom,
        }}
      >
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {/* Header */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: 16,
              paddingVertical: 10,
            }}
          >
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
            <Text style={{ fontSize: 20, fontWeight: '800', color: theme.text }}>Tài khoản</Text>
          </View>

          <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
            {/* Avatar + Tên inline */}
            <View
              style={{
                backgroundColor: theme.card,
                borderRadius: 24,
                padding: 22,
                marginTop: 8,
                alignItems: 'center',
                borderWidth: 1,
                borderColor: theme.border,
              }}
            >
              <TouchableOpacity onPress={() => setAvatarMenuOpen(true)} activeOpacity={0.8}>
                <View
                  style={{
                    width: 96,
                    height: 96,
                    borderRadius: 48,
                    backgroundColor: avatarColor + '24',
                    borderWidth: 3,
                    borderColor: avatarColor,
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                  }}
                >
                  {avatarUri ? (
                    <Image source={{ uri: avatarUri }} style={{ width: 96, height: 96 }} resizeMode="cover" />
                  ) : (
                    <Ionicons name={avatarIcon as any} size={44} color={avatarColor} />
                  )}
                </View>
                <View
                  style={{
                    position: 'absolute',
                    right: 0,
                    bottom: 0,
                    width: 30,
                    height: 30,
                    borderRadius: 15,
                    backgroundColor: theme.primary,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: 2,
                    borderColor: theme.card,
                  }}
                >
                  <Ionicons name="camera" size={15} color="#fff" />
                </View>
              </TouchableOpacity>

              {/* Tên người sử dụng + icon bút chì sửa tại chỗ */}
              {editingName ? (
                <TextInput
                  value={name}
                  onChangeText={setName}
                  onSubmitEditing={commitName}
                  onBlur={commitName}
                  returnKeyType="done"
                  maxLength={30}
                  autoFocus
                  placeholder="Nhập tên của bạn..."
                  placeholderTextColor={theme.textSecondary}
                  style={{
                    marginTop: 14,
                    minWidth: 180,
                    maxWidth: '90%',
                    textAlign: 'center',
                    fontSize: 18,
                    fontWeight: '800',
                    color: theme.text,
                    backgroundColor: theme.bg,
                    borderRadius: 12,
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                    borderWidth: 1.5,
                    borderColor: theme.primary,
                  }}
                />
              ) : (
                <TouchableOpacity
                  onPress={() => setEditingName(true)}
                  activeOpacity={0.7}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    marginTop: 14,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                  }}
                >
                  <Text style={{ fontSize: 19, fontWeight: '800', color: theme.text }}>
                    {name.trim() || 'Người dùng'}
                  </Text>
                  <Ionicons name="pencil-outline" size={17} color={theme.primary} style={{ marginLeft: 8 }} />
                </TouchableOpacity>
              )}
            </View>

            {/* Chọn Avatar biểu tượng nhanh */}
            <View
              style={{
                backgroundColor: theme.card,
                borderRadius: 22,
                padding: 16,
                marginTop: 14,
                borderWidth: 1,
                borderColor: theme.border,
              }}
            >
              <Text style={{ fontSize: 13, fontWeight: '700', color: theme.textSecondary, marginBottom: 10 }}>
                HOẶC CHỌN BIỂU TƯỢNG AVATAR
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {AVATAR_ICONS.map((ic) => {
                  const active = !avatarUri && avatarIcon === ic;
                  return (
                    <TouchableOpacity
                      key={ic}
                      onPress={() => selectIcon(ic)}
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: 24,
                        backgroundColor: avatarColor + '22',
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderWidth: active ? 2.5 : 1,
                        borderColor: active ? avatarColor : 'transparent',
                      }}
                    >
                      <Ionicons name={ic as any} size={22} color={avatarColor} />
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={{ fontSize: 13, fontWeight: '700', color: theme.textSecondary, marginTop: 16, marginBottom: 10 }}>
                MÀU AVATAR
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {colorPalette.map((c) => (
                  <TouchableOpacity
                    key={c}
                    onPress={() => selectColor(c)}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 17,
                      backgroundColor: c,
                      borderWidth: avatarColor === c ? 3 : 0,
                      borderColor: theme.text,
                    }}
                  />
                ))}
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>

        {/* Bottom Banner 3 chức năng khi bấm vào Avatar */}
        {avatarMenuOpen && (
          <View
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'rgba(0,0,0,0.45)',
              justifyContent: 'flex-end',
              paddingHorizontal: 14,
              paddingBottom: Math.max(insets.bottom, 16) + 8,
            }}
          >
            <TouchableOpacity
              activeOpacity={1}
              onPress={() => setAvatarMenuOpen(false)}
              style={{ flex: 1 }}
            />
            <View
              style={{
                backgroundColor: theme.card,
                borderRadius: 22,
                borderWidth: 1,
                borderColor: theme.border,
                overflow: 'hidden',
              }}
            >
              <TouchableOpacity
                onPress={pickAvatarImage}
                activeOpacity={0.7}
                style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 16 }}
              >
                <Ionicons name="images-outline" size={22} color={theme.primary} style={{ marginRight: 14 }} />
                <Text style={{ fontSize: 16, fontWeight: '600', color: theme.text }}>Chọn ảnh từ thư viện</Text>
              </TouchableOpacity>

              <View style={{ height: 1, backgroundColor: theme.border, marginLeft: 54 }} />

              <TouchableOpacity
                onPress={takeAvatarPhoto}
                activeOpacity={0.7}
                style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 16 }}
              >
                <Ionicons name="camera-outline" size={22} color={theme.primary} style={{ marginRight: 14 }} />
                <Text style={{ fontSize: 16, fontWeight: '600', color: theme.text }}>Chụp ảnh mới</Text>
              </TouchableOpacity>

              <View style={{ height: 1, backgroundColor: theme.border, marginLeft: 54 }} />

              <TouchableOpacity
                onPress={removeAvatarImage}
                activeOpacity={0.7}
                style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 16 }}
              >
                <Ionicons name="trash-outline" size={22} color={theme.expense} style={{ marginRight: 14 }} />
                <Text style={{ fontSize: 16, fontWeight: '600', color: theme.expense }}>Xóa ảnh đại diện</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              onPress={() => setAvatarMenuOpen(false)}
              activeOpacity={0.75}
              style={{
                backgroundColor: theme.card,
                borderRadius: 18,
                paddingVertical: 15,
                alignItems: 'center',
                marginTop: 10,
                borderWidth: 1,
                borderColor: theme.border,
              }}
            >
              <Text style={{ fontSize: 16, fontWeight: '700', color: theme.textSecondary }}>Hủy</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </Modal>
  );
}
