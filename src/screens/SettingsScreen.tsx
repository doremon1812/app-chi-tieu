import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Share, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { TransactionType } from '../types';
import { colorPalette } from '../constants/theme';
import { TYPE_LABEL } from '../constants/defaults';
import { createCategory, deleteCategory, getLastBackupTime, resetAllData, seedDemoTransactions } from '../db/database';
import { exportBackupToShareSheet, importBackupFromPicker } from '../db/backup';
import { parseNotificationText } from '../utils/txParser';

const TYPES: TransactionType[] = ['expense', 'income', 'transfer'];

export default function SettingsScreen() {
  const { wallets, categories, refreshAll, theme, themeMode, setThemeMode, shortcutBaseUrl, lastReceivedUrl, openTxModal } = useApp();
  const [lastBackup, setLastBackup] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [catType, setCatType] = useState<TransactionType>('expense');
  const [newCat, setNewCat] = useState('');

  const card = {
    backgroundColor: theme.card,
    borderRadius: 22,
    padding: 16,
    marginTop: 14,
    borderWidth: 1,
    borderColor: theme.border,
  };
  const h = { fontWeight: '800' as const, fontSize: 16, color: theme.text, marginBottom: 8 };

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

  const addCat = () => run(async () => {
    const name = newCat.trim();
    if (!name) return;
    await createCategory({ name, type: catType, icon: 'ellipsis-horizontal', color: colorPalette[Math.floor(Math.random() * colorPalette.length)] });
    setNewCat('');
    await refreshAll();
  });

  const delCat = (id: number, name: string) =>
    Alert.alert('Xóa danh mục', `Xóa "${name}"? Giao dịch cũ sẽ chuyển thành "Chưa phân loại".`, [
      { text: 'Hủy', style: 'cancel' },
      { text: 'Xóa', style: 'destructive', onPress: () => run(async () => { await deleteCategory(id); await refreshAll(); }) },
    ]);

  const demo = () => run(async () => { await seedDemoTransactions(); await refreshAll(); Alert.alert('Xong', 'Đã thêm dữ liệu mẫu.'); });

  const reset = () =>
    Alert.alert('Xóa toàn bộ dữ liệu', 'Hành động này không thể hoàn tác. Hãy sao lưu trước!', [
      { text: 'Hủy', style: 'cancel' },
      { text: 'Xóa hết', style: 'destructive', onPress: () => run(async () => { await resetAllData(); await refreshAll(); }) },
    ]);

  const shareShortcutUrl = () => {
    Share.share({ message: shortcutBaseUrl }).catch(() => {});
  };

  const testParser = () => {
    const sample = 'MoMo: Thanh toán thành công -55.000đ tại Highlands Coffee';
    const parsed = parseNotificationText(sample, wallets, categories);
    openTxModal({ prefill: parsed });
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
        <Text style={{ fontSize: 26, fontWeight: '800', color: theme.text }}>Cài đặt ⚙️</Text>

        {/* Theme Switcher Card */}
        <View style={card}>
          <Text style={h}>Giao diện (Theme)</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TouchableOpacity
              onPress={() => setThemeMode('light')}
              style={{
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                paddingVertical: 12,
                borderRadius: 16,
                backgroundColor: themeMode === 'light' ? theme.primary : theme.cardSoft,
                borderWidth: 1,
                borderColor: themeMode === 'light' ? theme.primary : theme.border,
              }}
            >
              <Ionicons name="sunny" size={18} color={themeMode === 'light' ? '#fff' : theme.primary} />
              <Text style={{ marginLeft: 8, fontWeight: '700', color: themeMode === 'light' ? '#fff' : theme.text }}>
                Trắng (Sáng)
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setThemeMode('dark')}
              style={{
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                paddingVertical: 12,
                borderRadius: 16,
                backgroundColor: themeMode === 'dark' ? theme.primary : theme.cardSoft,
                borderWidth: 1,
                borderColor: themeMode === 'dark' ? theme.primary : theme.border,
              }}
            >
              <Ionicons name="moon" size={18} color={themeMode === 'dark' ? '#fff' : theme.textSecondary} />
              <Text style={{ marginLeft: 8, fontWeight: '700', color: themeMode === 'dark' ? '#fff' : theme.text }}>
                Tối (Dark)
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Back Tap iPhone Automation Card */}
        <View style={card}>
          <Text style={h}>Gõ 2 lần mặt lưng (MoMo & Ngân hàng) 📱</Text>
          <Text style={{ color: theme.textSecondary, fontSize: 13, lineHeight: 19, marginBottom: 10 }}>
            Khi có thông báo hoặc màn hình chuyển khoản MoMo / ngân hàng, gõ 2 lần mặt lưng iPhone để tự đọc chữ và điền giao dịch:
          </Text>
          <Text style={{ color: theme.text, fontSize: 12, fontWeight: '700', marginBottom: 4 }}>Đầu link dùng trong Phím tắt (Shortcuts):</Text>
          <TextInput
            value={shortcutBaseUrl}
            editable={false}
            selectTextOnFocus
            style={{
              backgroundColor: theme.bg,
              borderRadius: 12,
              padding: 10,
              color: theme.primary,
              fontSize: 12,
              fontWeight: '700',
              borderWidth: 1,
              borderColor: theme.border,
              marginBottom: 8,
            }}
          />
          <Text style={{ color: theme.textSecondary, fontSize: 12, lineHeight: 18 }}>
            1. Mở app <Text style={{ color: theme.text, fontWeight: '700' }}>Phím tắt (Shortcuts)</Text> → bấm <Text style={{ color: theme.text, fontWeight: '700' }}>+</Text> tạo phím tắt mới tên "Ghi chi tiêu".{'\n'}
            2. Thêm 4 bước lần lượt:{'\n'}
               • <Text style={{ color: theme.text, fontWeight: '700' }}>Chụp ảnh màn hình</Text> (Take Screenshot){'\n'}
               • <Text style={{ color: theme.text, fontWeight: '700' }}>Trích xuất văn bản từ hình ảnh</Text> (Extract Text from Image){'\n'}
               • <Text style={{ color: theme.text, fontWeight: '700' }}>Mã hóa URL</Text> (URL Encode) văn bản vừa tách{'\n'}
               • <Text style={{ color: theme.text, fontWeight: '700' }}>Mở URL</Text>: dán đầu link ở trên rồi nối biến <Text style={{ color: theme.text, fontWeight: '700' }}>URL đã mã hóa</Text> vào ngay sau dấu `=` (thêm `&save=1` ở cuối nếu muốn tự lưu không cần hỏi).{'\n'}
            3. Vào <Text style={{ color: theme.text, fontWeight: '700' }}>Cài đặt iPhone → Trợ năng → Cảm ứng → Chạm vào mặt sau → Chạm hai lần</Text> → chọn phím tắt "Ghi chi tiêu".
          </Text>
          <Btn icon="share-outline" text="Sao chép / Chia sẻ đầu link" color={theme.primary} onPress={shareShortcutUrl} />
          <Btn icon="sparkles" text="Thử đọc mẫu thông báo MoMo" color={theme.income} onPress={testParser} />
          {lastReceivedUrl && (
            <Text style={{ color: theme.textSecondary, fontSize: 11, marginTop: 10 }} numberOfLines={3}>
              Link nhận gần nhất: {lastReceivedUrl}
            </Text>
          )}
        </View>

        <View style={card}>
          <Text style={h}>Sao lưu & Khôi phục</Text>
          <Text style={{ color: theme.textSecondary, fontSize: 13, marginBottom: 10 }}>
            Lần sao lưu gần nhất: {lastBackup ? new Date(lastBackup).toLocaleString('vi-VN') : 'chưa có'}
          </Text>
          <Btn icon="cloud-upload" text="Xuất file sao lưu (.json)" color={theme.primary} onPress={doExport} />
          <Btn icon="cloud-download" text="Khôi phục từ file (.json)" color={theme.income} onPress={doImport} />
          <Text style={{ color: theme.textSecondary, fontSize: 12, marginTop: 10, lineHeight: 17 }}>
            Mẹo: khi bảng chia sẻ iOS hiện ra, chọn "Drive" để lưu lên Google Drive (hoặc "Lưu vào Tệp"). Khi khôi phục, chọn file từ Drive / iCloud / Tệp.
          </Text>
          {busy && <ActivityIndicator style={{ marginTop: 10 }} color={theme.primary} />}
        </View>

        <View style={card}>
          <Text style={h}>Quản lý danh mục</Text>
          <View style={{ flexDirection: 'row', backgroundColor: theme.cardSoft, borderRadius: 14, padding: 4, marginBottom: 10, borderWidth: 1, borderColor: theme.border }}>
            {TYPES.map((t) => (
              <TouchableOpacity key={t} onPress={() => setCatType(t)} style={{ flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center', backgroundColor: catType === t ? theme.card : 'transparent' }}>
                <Text style={{ fontWeight: '700', fontSize: 12, color: catType === t ? theme.primary : theme.textSecondary }}>{t === 'transfer' ? 'Phân loại CT' : TYPE_LABEL[t]}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {categories.filter((c) => c.type === catType).map((c) => (
            <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}>
              <View style={{ width: 32, height: 32, borderRadius: 12, backgroundColor: c.color + '22', alignItems: 'center', justifyContent: 'center', marginRight: 10 }}>
                <Ionicons name={c.icon as any} size={16} color={c.color} />
              </View>
              <Text style={{ flex: 1, color: theme.text, fontWeight: '600' }}>{c.name}</Text>
              <TouchableOpacity onPress={() => delCat(c.id, c.name)} hitSlop={10}>
                <Ionicons name="trash-outline" size={18} color={theme.expense} />
              </TouchableOpacity>
            </View>
          ))}
          <View style={{ flexDirection: 'row', marginTop: 10 }}>
            <TextInput
              value={newCat}
              onChangeText={setNewCat}
              placeholder="Tên danh mục mới"
              placeholderTextColor={theme.textSecondary}
              style={{
                flex: 1, backgroundColor: theme.bg, borderRadius: 14, padding: 11, marginRight: 8,
                color: theme.text, borderWidth: 1, borderColor: theme.border,
              }}
            />
            <TouchableOpacity onPress={addCat} style={{ backgroundColor: theme.primary, borderRadius: 14, paddingHorizontal: 18, justifyContent: 'center' }}>
              <Text style={{ color: '#fff', fontWeight: '700' }}>Thêm</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={card}>
          <Text style={h}>Dữ liệu</Text>
          <Btn icon="flask" text="Thêm dữ liệu mẫu" color={theme.warning} onPress={demo} />
          <Btn icon="trash" text="Xóa toàn bộ dữ liệu" color={theme.expense} onPress={reset} />
        </View>
      </ScrollView>
    </SafeAreaView>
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
