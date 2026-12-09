import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { HapticsLevel } from '../types';
import { clearAllTransactions, getLastBackupTime, seedDemoTransactions } from '../db/database';
import { exportBackupToShareSheet, importBackupFromPicker } from '../db/backup';
import WalletsScreen from './WalletsScreen';
import CategoriesModal from '../components/CategoriesModal';
import SmartRecordModal from '../components/SmartRecordModal';

export default function SettingsScreen() {
  const { refreshAll, theme, themeMode, toggleTheme, hapticsLevel, setHapticsLevel, profile, openAccountModal } = useApp();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const lastHandledWalletsAtRef = useRef<number | null>(null);
  const insets = useSafeAreaInsets();
  const [lastBackup, setLastBackup] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [walletsOpen, setWalletsOpen] = useState(false);
  const [catsOpen, setCatsOpen] = useState(false);
  const [smartOpen, setSmartOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);

  useEffect(() => {
    setAvatarLoadFailed(false);
  }, [profile.avatarUri]);

  const openWalletsAt = route.params?.openWalletsAt;
  useEffect(() => {
    if (typeof openWalletsAt === 'number' && openWalletsAt !== lastHandledWalletsAtRef.current) {
      lastHandledWalletsAtRef.current = openWalletsAt;
      setWalletsOpen(true);
    }
  }, [openWalletsAt]);

  useEffect(() => {
    const scrollTop = () => {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    };
    const unsubFocus = navigation.addListener('focus', scrollTop);
    const unsubTabPress = navigation.addListener('tabPress', scrollTop);
    return () => {
      unsubFocus();
      unsubTabPress();
    };
  }, [navigation]);

  const loadBackupTime = () => getLastBackupTime().then(setLastBackup);
  useEffect(() => { loadBackupTime(); }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (e: any) { Alert.alert('Lỗi', e?.message ?? String(e)); } finally { setBusy(false); }
  };

  const doExport = () => run(async () => { await exportBackupToShareSheet(); await loadBackupTime(); });

  const doImport = () => {
    Alert.alert('Khôi phục dữ liệu', 'Dữ liệu hiện tại sẽ bị THAY THẾ bằng nội dung file sao lưu. Tiếp tục?', [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Chọn file', style: 'destructive',
        onPress: () => run(async () => {
          const ok = await importBackupFromPicker();
          if (ok) { await refreshAll(); Alert.alert('Thành công', 'Đã khôi phục dữ liệu.'); }
        }),
      },
    ]);
  };

  const doSeedDemo = () => {
    if (!__DEV__) return;
    run(async () => {
      await seedDemoTransactions();
      await refreshAll();
      Alert.alert('Xong', 'Đã thêm dữ liệu mẫu 2 tháng (chỉ dùng khi test).');
    });
  };

  const doClearTransactions = () => {
    Alert.alert(
      'Xóa tất cả giao dịch',
      'Toàn bộ lịch sử giao dịch sẽ bị xóa vĩnh viễn. Danh sách ví, danh mục và cài đặt vẫn được giữ nguyên.',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa tất cả',
          style: 'destructive',
          onPress: () =>
            run(async () => {
              await clearAllTransactions();
              await refreshAll();
              Alert.alert('Đã xóa', 'Đã xóa toàn bộ giao dịch.');
            }),
        },
      ],
    );
  };

  const Divider = () => <View style={{ height: 1, backgroundColor: theme.border, marginLeft: 58 }} />;

  const MenuRow = ({
    icon,
    label,
    rightText,
    onPress,
  }: {
    icon: string;
    label: string;
    rightText?: string;
    onPress: () => void;
  }) => (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.65}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 18,
        paddingVertical: 16,
      }}
    >
      <Ionicons name={icon as any} size={24} color={theme.text} style={{ marginRight: 16 }} />
      <Text style={{ flex: 1, fontSize: 16, fontWeight: '500', color: theme.text }}>{label}</Text>
      {rightText ? (
        <Text style={{ fontSize: 13, color: theme.textSecondary, marginRight: 6 }} numberOfLines={1}>
          {rightText}
        </Text>
      ) : null}
      <Ionicons name="chevron-forward" size={20} color={theme.textSecondary} />
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top']}>
      <ScrollView ref={scrollRef} contentContainerStyle={{ padding: 16, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
        {/* Danh sách mục chọn cài đặt */}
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
            onPress={openAccountModal}
            activeOpacity={0.65}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: 18,
              paddingVertical: 15,
            }}
          >
            <View
              style={{
                width: 28,
                height: 28,
                borderRadius: 14,
                backgroundColor: theme.primarySoft,
                borderWidth: 1.5,
                borderColor: theme.primary,
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
                marginRight: 14,
              }}
            >
              {profile.avatarUri && !avatarLoadFailed ? (
                <Image
                  source={{ uri: profile.avatarUri }}
                  style={{ width: 28, height: 28 }}
                  resizeMode="cover"
                  onError={() => setAvatarLoadFailed(true)}
                />
              ) : (
                <Ionicons name="person" size={15} color={theme.primary} />
              )}
            </View>
            <Text style={{ flex: 1, fontSize: 16, fontWeight: '500', color: theme.text }}>Tài khoản</Text>
            {profile.name ? (
              <Text style={{ fontSize: 13, color: theme.textSecondary, marginRight: 6 }} numberOfLines={1}>
                {profile.name}
              </Text>
            ) : null}
            <Ionicons name="chevron-forward" size={20} color={theme.textSecondary} />
          </TouchableOpacity>

          <Divider />
          <MenuRow icon="wallet-outline" label="Ví của tôi" onPress={() => setWalletsOpen(true)} />
          <Divider />
          <MenuRow icon="cube-outline" label="Quản lý danh mục" onPress={() => setCatsOpen(true)} />
          <Divider />
          <MenuRow icon="sparkles-outline" label="Ghi giao dịch thông minh" onPress={() => setSmartOpen(true)} />
          <Divider />
          <TouchableOpacity
            onPress={toggleTheme}
            activeOpacity={0.65}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: 18,
              paddingVertical: 16,
            }}
          >
            <Ionicons
              name={themeMode === 'dark' ? 'moon-outline' : 'sunny-outline'}
              size={24}
              color={theme.text}
              style={{ marginRight: 16 }}
            />
            <Text style={{ flex: 1, fontSize: 16, fontWeight: '500', color: theme.text }}>Giao diện</Text>
            <View
              style={{
                backgroundColor: theme.primarySoft,
                paddingHorizontal: 12,
                paddingVertical: 4,
                borderRadius: 12,
              }}
            >
              <Text style={{ fontSize: 13, fontWeight: '700', color: theme.primary }}>
                {themeMode === 'dark' ? 'Tối' : 'Sáng'}
              </Text>
            </View>
          </TouchableOpacity>
          <Divider />
          <TouchableOpacity
            onPress={() => {
              const order: HapticsLevel[] = ['off', 'light', 'medium', 'heavy'];
              const next = order[(order.indexOf(hapticsLevel) + 1) % order.length];
              setHapticsLevel(next);
            }}
            activeOpacity={0.65}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: 18,
              paddingVertical: 16,
            }}
          >
            <Ionicons
              name="phone-portrait-outline"
              size={24}
              color={theme.text}
              style={{ marginRight: 16 }}
            />
            <Text style={{ flex: 1, fontSize: 16, fontWeight: '500', color: theme.text }}>Rung phản hồi</Text>
            <View
              style={{
                backgroundColor: hapticsLevel === 'off' ? theme.cardSoft : theme.primarySoft,
                paddingHorizontal: 12,
                paddingVertical: 4,
                borderRadius: 12,
              }}
            >
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: '700',
                  color: hapticsLevel === 'off' ? theme.textSecondary : theme.primary,
                }}
              >
                {hapticsLevel === 'off'
                  ? 'Tắt'
                  : hapticsLevel === 'light'
                    ? 'Yếu'
                    : hapticsLevel === 'medium'
                      ? 'Vừa'
                      : 'Mạnh'}
              </Text>
            </View>
          </TouchableOpacity>
          <Divider />
          <MenuRow icon="cloud-outline" label="Sao lưu & Khôi phục" onPress={() => setBackupOpen(true)} />
          {__DEV__ && (
            <>
              <Divider />
              <TouchableOpacity
                onPress={doSeedDemo}
                activeOpacity={0.65}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingHorizontal: 18,
                  paddingVertical: 16,
                }}
              >
                <Ionicons name="flask-outline" size={24} color={theme.warning} style={{ marginRight: 16 }} />
                <Text style={{ flex: 1, fontSize: 16, fontWeight: '600', color: theme.warning }}>
                  Thêm dữ liệu test 2 tháng (DEV)
                </Text>
              </TouchableOpacity>
            </>
          )}
          <Divider />
          <TouchableOpacity
            onPress={doClearTransactions}
            activeOpacity={0.65}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: 18,
              paddingVertical: 16,
            }}
          >
            <Ionicons name="trash-outline" size={24} color={theme.expense} style={{ marginRight: 16 }} />
            <Text style={{ flex: 1, fontSize: 16, fontWeight: '600', color: theme.expense }}>
              Xóa tất cả giao dịch
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Modal Ví của tôi */}
      <Modal
        visible={walletsOpen}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setWalletsOpen(false)}
      >
        <WalletsScreen onClose={() => setWalletsOpen(false)} />
      </Modal>

      {/* Modal Quản lý danh mục */}
      <CategoriesModal visible={catsOpen} onClose={() => setCatsOpen(false)} />

      {/* Modal Ghi giao dịch thông minh */}
      <SmartRecordModal visible={smartOpen} onClose={() => setSmartOpen(false)} />

      {/* Modal Sao lưu & Khôi phục */}
      <Modal
        visible={backupOpen}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setBackupOpen(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: theme.bg,
            paddingTop: Math.max(insets.top, 16),
            paddingBottom: insets.bottom,
          }}
        >
          <SubHeader title="Sao lưu & Khôi phục" onBack={() => setBackupOpen(false)} theme={theme} />
          <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40 }}>
            <View
              style={{
                backgroundColor: theme.card,
                borderRadius: 22,
                padding: 16,
                borderWidth: 1,
                borderColor: theme.border,
              }}
            >
              <Text style={{ color: theme.textSecondary, fontSize: 13, marginBottom: 10 }}>
                Lần sao lưu gần nhất: {lastBackup ? new Date(lastBackup).toLocaleString('vi-VN') : 'chưa có'}
              </Text>
              <Btn icon="cloud-upload" text="Xuất file sao lưu (.json)" color={theme.primary} onPress={doExport} />
              <Btn icon="cloud-download" text="Khôi phục từ file (.json)" color={theme.income} onPress={doImport} />
              <Text style={{ color: theme.textSecondary, fontSize: 12, marginTop: 12, lineHeight: 18 }}>
                Mẹo: khi bảng chia sẻ iOS hiện ra, chọn "Drive" để lưu lên Google Drive (hoặc "Lưu vào Tệp"). Khi khôi phục, chọn file từ Drive / iCloud / Tệp.
              </Text>
              {busy && <ActivityIndicator style={{ marginTop: 12 }} color={theme.primary} />}
            </View>
          </ScrollView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function SubHeader({ title, onBack, theme }: { title: string; onBack: () => void; theme: any }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10 }}>
      <TouchableOpacity
        onPress={onBack}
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
      <Text style={{ fontSize: 20, fontWeight: '800', color: theme.text }}>{title}</Text>
    </View>
  );
}

function Btn({ icon, text, color, onPress }: { icon: string; text: string; color: string; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: color + '1F', borderRadius: 16, padding: 14, marginTop: 8 }}>
      <Ionicons name={icon as any} size={20} color={color} />
      <Text style={{ color, fontWeight: '700', marginLeft: 10 }}>{text}</Text>
    </TouchableOpacity>
  );
}
