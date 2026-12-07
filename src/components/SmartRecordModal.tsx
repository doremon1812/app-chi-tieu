import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Linking,
  Modal,
  ScrollView,
  Share,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';

const SHORTCUT_LINK = 'sochitieu://auto?text=';
const APPLE_PAY_LINK = 'sochitieu://applepay?amount=&merchant=&card=&name=';
const MOMO_NOTIFY_LINK = 'sochitieu://momo?text=';
const VCB_NOTIFY_LINK = 'sochitieu://vcb?text=';
const BIDV_NOTIFY_LINK = 'sochitieu://bidv?text=';

const ICLOUD_BACKTAP_URL = 'https://www.icloud.com/shortcuts/92f55edc7ed1418cbc784129bd9bc099';
const ICLOUD_APPLEPAY_URL = 'https://www.icloud.com/shortcuts/01a66df699c24094a1bff972edabac19';
const ICLOUD_MOMO_URL = 'https://www.icloud.com/shortcuts/914fe57c3e104bd38860edb5249edfc9';
const ICLOUD_VCB_URL = 'https://www.icloud.com/shortcuts/63816dc3360b4cd79135dbf6ec53b3c0';
const ICLOUD_BIDV_URL = 'https://www.icloud.com/shortcuts/1e80b5cceefc414fbfd9b1ff457b65ad';
const GUIDE_IMAGE = require('../assets/double-tab-guide.jpg');

type PageType = 'main' | 'backtap' | 'applepay' | 'momo' | 'vcb' | 'bidv';

export default function SmartRecordModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { theme } = useApp();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const [page, setPage] = useState<PageType>('main');

  const resolvedGuide = typeof Image.resolveAssetSource === 'function' ? Image.resolveAssetSource(GUIDE_IMAGE) : null;
  const guideRatio = resolvedGuide?.width && resolvedGuide?.height
    ? resolvedGuide.height / resolvedGuide.width
    : 1.3;
  const guideW = Math.max(200, screenWidth - 66);
  const guideH = Math.round(guideW * guideRatio);

  useEffect(() => {
    if (!visible) return;
    setPage('main');
  }, [visible]);

  const handleClose = () => {
    setPage('main');
    onClose();
  };

  const shareText = (text: string) => {
    Share.share({ message: text }).catch(() => {});
  };

  const openIcloudShortcut = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch (e: any) {
      Alert.alert('Không mở được Phím tắt', e?.message ?? String(e));
    }
  };

  const card = {
    backgroundColor: theme.card,
    borderRadius: 22,
    padding: 16,
    marginTop: 14,
    borderWidth: 1,
    borderColor: theme.border,
  };

  const headerTitle =
    page === 'backtap'
      ? 'Gõ 2 lần mặt lưng'
      : page === 'applepay'
        ? 'Tự động nhập từ Apple Pay'
        : page === 'momo'
          ? 'Thông báo MoMo'
          : page === 'vcb'
            ? 'Thông báo VCB'
            : page === 'bidv'
              ? 'Thông báo BIDV'
              : 'Ghi giao dịch thông minh';

  const Divider = () => <View style={{ height: 1, backgroundColor: theme.border, marginLeft: 72 }} />;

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
            onPress={() => (page !== 'main' ? setPage('main') : handleClose())}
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
          <Text style={{ fontSize: 20, fontWeight: '800', color: theme.text, flex: 1 }} numberOfLines={1}>
            {headerTitle}
          </Text>
        </View>

        {page === 'main' ? (
          <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40 }}>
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
                onPress={() => setPage('backtap')}
                activeOpacity={0.65}
                style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 16 }}
              >
                <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: theme.primarySoft, alignItems: 'center', justifyContent: 'center', marginRight: 14 }}>
                  <Ionicons name="phone-portrait-outline" size={22} color={theme.primary} />
                </View>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={{ fontSize: 16, fontWeight: '600', color: theme.text }}>Gõ 2 lần mặt lưng</Text>
                  <Text style={{ fontSize: 12, color: theme.textSecondary, marginTop: 2 }}>
                    Tự động đọc biên lai MoMo & ngân hàng
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={theme.textSecondary} />
              </TouchableOpacity>

              <Divider />

              <TouchableOpacity
                onPress={() => setPage('applepay')}
                activeOpacity={0.65}
                style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 16 }}
              >
                <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: theme.income + '22', alignItems: 'center', justifyContent: 'center', marginRight: 14 }}>
                  <Ionicons name="card-outline" size={22} color={theme.income} />
                </View>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={{ fontSize: 16, fontWeight: '600', color: theme.text }}>Tự động nhập từ Apple Pay</Text>
                  <Text style={{ fontSize: 12, color: theme.textSecondary, marginTop: 2 }}>
                    Tự ghi chi tiêu ngay khi chạm thẻ Apple Pay
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={theme.textSecondary} />
              </TouchableOpacity>

              <Divider />

              <TouchableOpacity
                onPress={() => setPage('momo')}
                activeOpacity={0.65}
                style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 16 }}
              >
                <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: '#D82D8B22', alignItems: 'center', justifyContent: 'center', marginRight: 14 }}>
                  <Ionicons name="notifications-outline" size={22} color="#D82D8B" />
                </View>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={{ fontSize: 16, fontWeight: '600', color: theme.text }}>Thông báo MoMo</Text>
                  <Text style={{ fontSize: 12, color: theme.textSecondary, marginTop: 2 }}>
                    Chỉ lọc thông báo nhận/chuyển tiền MoMo (bỏ qua quảng cáo)
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={theme.textSecondary} />
              </TouchableOpacity>

              <Divider />

              <TouchableOpacity
                onPress={() => setPage('vcb')}
                activeOpacity={0.65}
                style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 16 }}
              >
                <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: '#16A34A22', alignItems: 'center', justifyContent: 'center', marginRight: 14 }}>
                  <Ionicons name="business-outline" size={22} color="#16A34A" />
                </View>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={{ fontSize: 16, fontWeight: '600', color: theme.text }}>Thông báo VCB</Text>
                  <Text style={{ fontSize: 12, color: theme.textSecondary, marginTop: 2 }}>
                    Chỉ lọc biến động số dư VCB Digibank (+/- VND)
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={theme.textSecondary} />
              </TouchableOpacity>

              <Divider />

              <TouchableOpacity
                onPress={() => setPage('bidv')}
                activeOpacity={0.65}
                style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 16 }}
              >
                <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: '#006B6822', alignItems: 'center', justifyContent: 'center', marginRight: 14 }}>
                  <Ionicons name="business-outline" size={22} color="#006B68" />
                </View>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={{ fontSize: 16, fontWeight: '600', color: theme.text }}>Thông báo BIDV</Text>
                  <Text style={{ fontSize: 12, color: theme.textSecondary, marginTop: 2 }}>
                    Chỉ lọc biến động số dư BIDV SmartBanking (+/- VND)
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={card}>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                <Ionicons name="lock-closed-outline" size={18} color={theme.primary} style={{ marginRight: 8 }} />
                <Text style={{ fontSize: 15, fontWeight: '800', color: theme.text }}>
                  Giữ thông báo khi tắt / khóa màn hình
                </Text>
              </View>
              <Text style={{ color: theme.textSecondary, fontSize: 13, lineHeight: 21 }}>
                iOS chặn mở app khi khóa máy. Để không mất giao dịch lúc tắt màn hình, thêm 2 bước đầu tiên vào Tự động hóa MoMo / VCB / BIDV:{'\n'}
                1. <Text style={{ color: theme.text, fontWeight: '700' }}>Văn bản</Text>: ghi{' '}
                <Text style={{ color: theme.primary, fontWeight: '700' }}>vcb|</Text> (hoặc{' '}
                <Text style={{ color: theme.primary, fontWeight: '700' }}>momo|</Text>,{' '}
                <Text style={{ color: theme.primary, fontWeight: '700' }}>bidv|</Text>) + biến{' '}
                <Text style={{ color: theme.text, fontWeight: '700' }}>Thông báo</Text>.{'\n'}
                2. <Text style={{ color: theme.text, fontWeight: '700' }}>Nối vào tệp văn bản</Text> → thư mục{' '}
                <Text style={{ color: theme.text, fontWeight: '700' }}>Trên iPhone / Sổ Chi Tiêu</Text> → tên tệp{' '}
                <Text style={{ color: theme.primary, fontWeight: '700' }}>pending-tx.txt</Text>.{'\n'}
                Khi bạn mở khóa và vào <Text style={{ color: theme.text, fontWeight: '700' }}>Sổ Chi Tiêu</Text>, app tự chống trùng và hiện lần lượt từng giao dịch đang chờ để bạn bấm Lưu.
              </Text>
            </View>
          </ScrollView>
        ) : page === 'backtap' ? (
          /* Trang Hướng dẫn Gõ 2 lần mặt lưng */
          <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40 }}>
            <View style={[card, { marginTop: 4 }]}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: theme.text, marginBottom: 8 }}>
                Link dùng trong Phím tắt
              </Text>
              <TextInput
                value={SHORTCUT_LINK}
                editable={false}
                selectTextOnFocus
                style={{
                  backgroundColor: theme.bg,
                  borderRadius: 12,
                  padding: 11,
                  color: theme.primary,
                  fontSize: 13,
                  fontWeight: '700',
                  borderWidth: 1,
                  borderColor: theme.border,
                  marginBottom: 10,
                }}
              />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity
                  onPress={() => shareText(SHORTCUT_LINK)}
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: theme.primary + '1F', borderRadius: 14, paddingVertical: 12 }}
                >
                  <Ionicons name="share-outline" size={18} color={theme.primary} style={{ marginRight: 6 }} />
                  <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 13 }}>Sao chép link</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => openIcloudShortcut(ICLOUD_BACKTAP_URL)}
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: theme.primary, borderRadius: 14, paddingVertical: 12 }}
                >
                  <Ionicons name="add-circle-outline" size={18} color="#fff" style={{ marginRight: 6 }} />
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>Tạo phím tắt</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={card}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: theme.text, marginBottom: 10 }}>
                Phần 1: Tạo Phím tắt "Ghi chi tiêu"
              </Text>
              <View style={{ borderRadius: 16, overflow: 'hidden', alignItems: 'center', backgroundColor: '#000' }}>
                <Image source={GUIDE_IMAGE} style={{ width: guideW, height: guideH }} resizeMode="contain" />
              </View>
            </View>

            <View style={card}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: theme.text, marginBottom: 10 }}>
                Phần 2: Gắn vào Gõ 2 lần mặt lưng iPhone
              </Text>
              <Text style={{ color: theme.textSecondary, fontSize: 13, lineHeight: 21 }}>
                1. Vào <Text style={{ color: theme.text, fontWeight: '700' }}>Cài đặt iPhone → Trợ năng → Cảm ứng → Chạm vào mặt sau</Text>.{'\n'}
                2. Chọn <Text style={{ color: theme.text, fontWeight: '700' }}>Chạm hai lần</Text> → cuộn xuống mục Phím tắt → chọn <Text style={{ color: theme.text, fontWeight: '700' }}>Ghi chi tiêu</Text>.{'\n'}
                3. Khi chuyển khoản MoMo / ngân hàng xong, chỉ cần <Text style={{ color: theme.text, fontWeight: '700' }}>gõ 2 lần mặt lưng iPhone</Text> để tự đọc số tiền, ngày giờ, ví và ghi vào sổ!
              </Text>
            </View>
          </ScrollView>
        ) : page === 'applepay' ? (
          /* Trang Hướng dẫn Apple Pay */
          <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40 }}>
            <View style={[card, { marginTop: 4 }]}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: theme.text, marginBottom: 8 }}>
                Link dùng trong Tự động hóa Apple Pay
              </Text>
              <TextInput
                value={APPLE_PAY_LINK}
                editable={false}
                selectTextOnFocus
                multiline
                style={{
                  backgroundColor: theme.bg,
                  borderRadius: 12,
                  padding: 11,
                  color: theme.primary,
                  fontSize: 12,
                  fontWeight: '700',
                  borderWidth: 1,
                  borderColor: theme.border,
                  marginBottom: 10,
                }}
              />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity
                  onPress={() => shareText(APPLE_PAY_LINK)}
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: theme.primary + '1F', borderRadius: 14, paddingVertical: 12 }}
                >
                  <Ionicons name="share-outline" size={18} color={theme.primary} style={{ marginRight: 6 }} />
                  <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 13 }}>Sao chép link</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => openIcloudShortcut(ICLOUD_APPLEPAY_URL)}
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: theme.primary, borderRadius: 14, paddingVertical: 12 }}
                >
                  <Ionicons name="add-circle-outline" size={18} color="#fff" style={{ marginRight: 6 }} />
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>Tạo phím tắt</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={card}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: theme.text, marginBottom: 10 }}>
                Cách cài đặt trên iPhone
              </Text>
              <Text style={{ color: theme.textSecondary, fontSize: 13, lineHeight: 22 }}>
                1. Bấm <Text style={{ color: theme.text, fontWeight: '700' }}>Tạo phím tắt</Text> ở trên (hoặc vào <Text style={{ color: theme.text, fontWeight: '700' }}>Phím tắt → Tự động hóa → + → Giao dịch</Text>).{'\n'}
                2. Chọn thẻ Apple Pay cần theo dõi, bật <Text style={{ color: theme.text, fontWeight: '700' }}>Tự động hóa</Text> và tắt <Text style={{ color: theme.text, fontWeight: '700' }}>Xác nhận trước khi chạy</Text>.{'\n'}
                3. Mỗi khi thanh toán Apple Pay, app tự mở sẵn popup Giao dịch mới đã điền Số tiền, Ví và Cửa hàng.
              </Text>
            </View>
          </ScrollView>
        ) : page === 'momo' ? (
          /* Trang Hướng dẫn Thông báo MoMo (lọc quảng cáo) */
          <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40 }}>
            <View style={[card, { marginTop: 4 }]}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: theme.text, marginBottom: 8 }}>
                Link dùng cho Thông báo MoMo
              </Text>
              <TextInput
                value={MOMO_NOTIFY_LINK}
                editable={false}
                selectTextOnFocus
                style={{
                  backgroundColor: theme.bg,
                  borderRadius: 12,
                  padding: 11,
                  color: '#D82D8B',
                  fontSize: 13,
                  fontWeight: '700',
                  borderWidth: 1,
                  borderColor: theme.border,
                  marginBottom: 10,
                }}
              />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity
                  onPress={() => shareText(MOMO_NOTIFY_LINK)}
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#D82D8B1F', borderRadius: 14, paddingVertical: 12 }}
                >
                  <Ionicons name="share-outline" size={18} color="#D82D8B" style={{ marginRight: 6 }} />
                  <Text style={{ color: '#D82D8B', fontWeight: '700', fontSize: 13 }}>Sao chép link</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => openIcloudShortcut(ICLOUD_MOMO_URL)}
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#D82D8B', borderRadius: 14, paddingVertical: 12 }}
                >
                  <Ionicons name="add-circle-outline" size={18} color="#fff" style={{ marginRight: 6 }} />
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>Tạo phím tắt</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={card}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: theme.text, marginBottom: 10 }}>
                Cách cài Tự động hóa MoMo (không bị quảng cáo nhảy app)
              </Text>
              <Text style={{ color: theme.textSecondary, fontSize: 13, lineHeight: 22 }}>
                1. Mở <Text style={{ color: theme.text, fontWeight: '700' }}>Phím tắt → Tự động hóa → + → Thông báo</Text>.{'\n'}
                2. Chỉ chọn duy nhất ứng dụng <Text style={{ color: theme.text, fontWeight: '700' }}>MoMo</Text>.{'\n'}
                3. <Text style={{ color: '#D82D8B', fontWeight: '800' }}>Quan trọng (lọc tin quảng cáo):</Text> bấm <Text style={{ color: theme.text, fontWeight: '700' }}>+ Thêm bộ lọc</Text> ngay dưới MoMo → đặt <Text style={{ color: theme.text, fontWeight: '700' }}>Nội dung chứa: Số tiền:</Text> *(hoặc dùng khối `Nếu [Thông báo] chứa [Số tiền:]` bọc quanh các bước bên dưới)*.{'\n'}
                4. Thêm 4 bước bên trong:{'\n'}
                   • <Text style={{ color: theme.text, fontWeight: '700' }}>URL Mã hóa</Text> cho biến <Text style={{ color: theme.text, fontWeight: '700' }}>Thông báo</Text>{'\n'}
                   • <Text style={{ color: theme.text, fontWeight: '700' }}>Văn bản</Text>: `sochitieu://momo?text=` + <Text style={{ color: theme.text, fontWeight: '700' }}>Văn bản URL đã giải mã</Text>{'\n'}
                   • <Text style={{ color: theme.text, fontWeight: '700' }}>URL</Text> (chọn Văn bản) → <Text style={{ color: theme.text, fontWeight: '700' }}>Mở URL</Text> (chọn URL).
              </Text>
            </View>
          </ScrollView>
        ) : page === 'vcb' ? (
          /* Trang Hướng dẫn Thông báo VCB (lọc chỉ biến động số dư) */
          <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40 }}>
            <View style={[card, { marginTop: 4 }]}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: theme.text, marginBottom: 8 }}>
                Link dùng cho Thông báo VCB
              </Text>
              <TextInput
                value={VCB_NOTIFY_LINK}
                editable={false}
                selectTextOnFocus
                style={{
                  backgroundColor: theme.bg,
                  borderRadius: 12,
                  padding: 11,
                  color: '#16A34A',
                  fontSize: 13,
                  fontWeight: '700',
                  borderWidth: 1,
                  borderColor: theme.border,
                  marginBottom: 10,
                }}
              />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity
                  onPress={() => shareText(VCB_NOTIFY_LINK)}
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#16A34A1F', borderRadius: 14, paddingVertical: 12 }}
                >
                  <Ionicons name="share-outline" size={18} color="#16A34A" style={{ marginRight: 6 }} />
                  <Text style={{ color: '#16A34A', fontWeight: '700', fontSize: 13 }}>Sao chép link</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => openIcloudShortcut(ICLOUD_VCB_URL)}
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#16A34A', borderRadius: 14, paddingVertical: 12 }}
                >
                  <Ionicons name="add-circle-outline" size={18} color="#fff" style={{ marginRight: 6 }} />
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>Tạo phím tắt</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={card}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: theme.text, marginBottom: 10 }}>
                Cách cài Tự động hóa VCB (chỉ bắt biến động số dư)
              </Text>
              <Text style={{ color: theme.textSecondary, fontSize: 13, lineHeight: 22 }}>
                1. Mở <Text style={{ color: theme.text, fontWeight: '700' }}>Phím tắt → Tự động hóa → + → Thông báo</Text>.{'\n'}
                2. Chỉ chọn duy nhất ứng dụng <Text style={{ color: theme.text, fontWeight: '700' }}>VCB Digibank</Text>.{'\n'}
                3. <Text style={{ color: '#16A34A', fontWeight: '800' }}>Quan trọng (lọc tin quảng cáo/OTP):</Text> bấm <Text style={{ color: theme.text, fontWeight: '700' }}>+ Thêm bộ lọc</Text> ngay dưới VCB Digibank → đặt <Text style={{ color: theme.text, fontWeight: '700' }}>Nội dung chứa: Số dư TK VCB</Text> *(chỉ thông báo cộng/trừ tiền thật mới có cụm chữ này)*.{'\n'}
                4. Thêm 4 bước bên dưới:{'\n'}
                   • <Text style={{ color: theme.text, fontWeight: '700' }}>URL Mã hóa</Text> cho biến <Text style={{ color: theme.text, fontWeight: '700' }}>Thông báo</Text>{'\n'}
                   • <Text style={{ color: theme.text, fontWeight: '700' }}>Văn bản</Text>: `sochitieu://vcb?text=` + <Text style={{ color: theme.text, fontWeight: '700' }}>Văn bản URL đã giải mã</Text>{'\n'}
                   • <Text style={{ color: theme.text, fontWeight: '700' }}>URL</Text> (chọn Văn bản) → <Text style={{ color: theme.text, fontWeight: '700' }}>Mở URL</Text> (chọn URL).
              </Text>
            </View>
          </ScrollView>
        ) : (
          /* Trang Hướng dẫn Thông báo BIDV (lọc chỉ biến động số dư) */
          <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40 }}>
            <View style={[card, { marginTop: 4 }]}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: theme.text, marginBottom: 8 }}>
                Link dùng cho Thông báo BIDV
              </Text>
              <TextInput
                value={BIDV_NOTIFY_LINK}
                editable={false}
                selectTextOnFocus
                style={{
                  backgroundColor: theme.bg,
                  borderRadius: 12,
                  padding: 11,
                  color: '#006B68',
                  fontSize: 13,
                  fontWeight: '700',
                  borderWidth: 1,
                  borderColor: theme.border,
                  marginBottom: 10,
                }}
              />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity
                  onPress={() => shareText(BIDV_NOTIFY_LINK)}
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#006B681F', borderRadius: 14, paddingVertical: 12 }}
                >
                  <Ionicons name="share-outline" size={18} color="#006B68" style={{ marginRight: 6 }} />
                  <Text style={{ color: '#006B68', fontWeight: '700', fontSize: 13 }}>Sao chép link</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => openIcloudShortcut(ICLOUD_BIDV_URL)}
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#006B68', borderRadius: 14, paddingVertical: 12 }}
                >
                  <Ionicons name="add-circle-outline" size={18} color="#fff" style={{ marginRight: 6 }} />
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>Tạo phím tắt</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={card}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: theme.text, marginBottom: 10 }}>
                Cách cài Tự động hóa BIDV (chỉ bắt biến động số dư)
              </Text>
              <Text style={{ color: theme.textSecondary, fontSize: 13, lineHeight: 22 }}>
                1. Mở <Text style={{ color: theme.text, fontWeight: '700' }}>Phím tắt → Tự động hóa → + → Thông báo</Text>.{'\n'}
                2. Chỉ chọn duy nhất ứng dụng <Text style={{ color: theme.text, fontWeight: '700' }}>BIDV SmartBanking</Text>.{'\n'}
                3. <Text style={{ color: '#006B68', fontWeight: '800' }}>Quan trọng (lọc tin quảng cáo/OTP):</Text> bấm <Text style={{ color: theme.text, fontWeight: '700' }}>+ Thêm bộ lọc</Text> → chọn <Text style={{ color: theme.text, fontWeight: '700' }}>Tin nhắn có chứa: Số tiền GD:</Text> *(chỉ thông báo cộng/trừ tiền thật của BIDV mới có cụm này)*.{'\n'}
                4. Thêm 4 bước bên dưới:{'\n'}
                   • <Text style={{ color: theme.text, fontWeight: '700' }}>URL Mã hóa</Text> cho biến <Text style={{ color: theme.text, fontWeight: '700' }}>Thông báo</Text>{'\n'}
                   • <Text style={{ color: theme.text, fontWeight: '700' }}>Văn bản</Text>: `sochitieu://bidv?text=` + <Text style={{ color: theme.text, fontWeight: '700' }}>Văn bản URL đã giải mã</Text>{'\n'}
                   • <Text style={{ color: theme.text, fontWeight: '700' }}>URL</Text> (chọn Văn bản) → <Text style={{ color: theme.text, fontWeight: '700' }}>Mở URL</Text> (chọn URL).
              </Text>
            </View>
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}
