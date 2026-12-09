import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { ThemeColors } from '../constants/theme';
import { TransactionWithDetails } from '../types';
import { formatVND } from '../utils/format';
import { selection } from '../utils/haptics';
import { fmtCompact } from './SpendingCalendar';
import TransactionItem from './TransactionItem';

let NativeMapView: any = null;
let NativeMarker: any = null;
if (Platform.OS !== 'web') {
  try {
    const maps = require('react-native-maps');
    NativeMapView = maps.default ?? maps.MapView;
    NativeMarker = maps.Marker;
  } catch {
    NativeMapView = null;
    NativeMarker = null;
  }
}

interface MapRegion {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
}

const USER_REGION_DELTA = 0.018;
let cachedUserRegion: MapRegion | null = null;
let inflightUserRegion: Promise<MapRegion | null> | null = null;

async function fetchUserRegionSilent(): Promise<MapRegion | null> {
  if (cachedUserRegion) return cachedUserRegion;
  if (Platform.OS === 'web') return null;
  if (inflightUserRegion) return inflightUserRegion;

  inflightUserRegion = (async () => {
    try {
      let perm = await Location.getForegroundPermissionsAsync();
      if (perm.status !== 'granted' && perm.canAskAgain) {
        perm = await Location.requestForegroundPermissionsAsync();
      }
      if (perm.status !== 'granted') return null;

      let pos = await Location.getLastKnownPositionAsync({ maxAge: 60000 }).catch(() => null);
      if (!pos) {
        pos = await Promise.race([
          Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
        ]).catch(() => null);
      }
      if (!pos) return null;

      cachedUserRegion = {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        latitudeDelta: USER_REGION_DELTA,
        longitudeDelta: USER_REGION_DELTA,
      };
      return cachedUserRegion;
    } catch {
      return null;
    } finally {
      inflightUserRegion = null;
    }
  })();

  return inflightUserRegion;
}

interface SpendingCluster {
  id: string;
  lat: number;
  lng: number;
  incomeTotal: number;
  expenseTotal: number;
  total: number;
  txs: TransactionWithDetails[];
  label: string;
}

function computeInitialRegion(txs: TransactionWithDetails[]): MapRegion {
  if (txs.length === 0) {
    return { latitude: 10.7769, longitude: 106.7009, latitudeDelta: 0.04, longitudeDelta: 0.04 };
  }
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const t of txs) {
    const lat = t.location_lat!;
    const lng = t.location_lng!;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
  }
  const latDelta = Math.max(0.012, (maxLat - minLat) * 1.45);
  const lngDelta = Math.max(0.012, (maxLng - minLng) * 1.45);
  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: latDelta,
    longitudeDelta: lngDelta,
  };
}

function clusterByRegion(txs: TransactionWithDetails[], region: MapRegion): SpendingCluster[] {
  if (txs.length === 0) return [];
  const latThresh = Math.max(0.00035, region.latitudeDelta * 0.15);
  const lngThresh = Math.max(0.00035, region.longitudeDelta * 0.15);

  const clusters: {
    latSum: number;
    lngSum: number;
    count: number;
    incomeTotal: number;
    expenseTotal: number;
    txs: TransactionWithDetails[];
  }[] = [];

  for (const tx of txs) {
    const lat = tx.location_lat!;
    const lng = tx.location_lng!;
    const inc = tx.type === 'income' ? tx.amount : 0;
    const exp = tx.type === 'expense' ? tx.amount : 0;
    let matched: (typeof clusters)[number] | null = null;
    for (const c of clusters) {
      const cLat = c.latSum / c.count;
      const cLng = c.lngSum / c.count;
      if (Math.abs(lat - cLat) <= latThresh && Math.abs(lng - cLng) <= lngThresh) {
        matched = c;
        break;
      }
    }
    if (matched) {
      matched.latSum += lat;
      matched.lngSum += lng;
      matched.count += 1;
      matched.incomeTotal += inc;
      matched.expenseTotal += exp;
      matched.txs.push(tx);
    } else {
      clusters.push({
        latSum: lat,
        lngSum: lng,
        count: 1,
        incomeTotal: inc,
        expenseTotal: exp,
        txs: [tx],
      });
    }
  }

  return clusters.map((c, idx) => {
    const lat = c.latSum / c.count;
    const lng = c.lngSum / c.count;
    const uniqueNames = Array.from(
      new Set(c.txs.map((t) => (t.location_name || '').trim()).filter(Boolean)),
    );
    const label =
      uniqueNames.length === 1
        ? uniqueNames[0]
        : uniqueNames.length > 1
          ? `${uniqueNames[0]} & ${uniqueNames.length - 1} điểm gần đó`
          : `Khu vực (${c.count} giao dịch)`;
    return {
      id: `${idx}-${c.count}-${Math.round(c.incomeTotal)}-${Math.round(c.expenseTotal)}`,
      lat,
      lng,
      incomeTotal: c.incomeTotal,
      expenseTotal: c.expenseTotal,
      total: c.incomeTotal + c.expenseTotal,
      txs: c.txs,
      label,
    };
  });
}

export interface SpendingMapCardProps {
  monthKey: string;
  transactions: TransactionWithDetails[];
  theme: ThemeColors;
  onPressTx: (tx: TransactionWithDetails) => void;
}

const SpendingMapCard = memo(function SpendingMapCard({
  monthKey,
  transactions,
  theme,
  onPressTx,
}: SpendingMapCardProps) {
  const insets = useSafeAreaInsets();
  const inlineMapRef = useRef<any>(null);
  const fullMapRef = useRef<any>(null);

  const locatedTxs = useMemo(
    () =>
      transactions.filter(
        (t) =>
          (t.type === 'income' || t.type === 'expense') &&
          typeof t.location_lat === 'number' &&
          Number.isFinite(t.location_lat) &&
          typeof t.location_lng === 'number' &&
          Number.isFinite(t.location_lng),
      ),
    [transactions],
  );

  const fitAllRegion = useMemo(() => computeInitialRegion(locatedTxs), [locatedTxs]);
  const [userRegion, setUserRegion] = useState<MapRegion | null>(cachedUserRegion);
  const defaultRegion = userRegion ?? fitAllRegion;
  const [region, setRegion] = useState<MapRegion>(defaultRegion);
  const [fullOpen, setFullOpen] = useState(false);
  const [selectedClusterId, setSelectedClusterId] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!cachedUserRegion) {
      fetchUserRegionSilent().then((r) => {
        if (!cancelled && r) {
          setUserRegion(r);
          setRegion(r);
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setRegion(userRegion ?? fitAllRegion);
    setSelectedClusterId(null);
  }, [monthKey, userRegion, fitAllRegion]);

  const clusters = useMemo(() => clusterByRegion(locatedTxs, region), [locatedTxs, region]);
  const maxTotal = useMemo(() => clusters.reduce((m, c) => Math.max(m, c.total), 1), [clusters]);
  const selectedCluster = useMemo(
    () => clusters.find((c) => c.id === selectedClusterId) ?? null,
    [clusters, selectedClusterId],
  );

  const canExpand = locatedTxs.length > 0 && Boolean(NativeMapView && NativeMarker);

  const handleOpenFullscreen = () => {
    if (!canExpand) return;
    selection();
    setFullOpen(true);
  };

  const handleResetZoom = (targetRef: React.RefObject<any>, clearSelection = false) => {
    selection();
    setRegion(fitAllRegion);
    if (clearSelection) setSelectedClusterId(null);
    targetRef.current?.animateToRegion(fitAllRegion, 260);
  };

  const handleLocateMe = async (targetRef: React.RefObject<any>, clearSelection = false) => {
    if (locating) return;
    selection();
    if (Platform.OS === 'web') {
      Alert.alert('Không hỗ trợ', 'Định vị hiện chỉ hỗ trợ trên điện thoại.');
      return;
    }

    setLocating(true);
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        Alert.alert(
          'Chưa có quyền vị trí',
          'Vui lòng cấp quyền truy cập vị trí trong Cài đặt để định vị điện thoại trên bản đồ.',
        );
        return;
      }

      let position = await Location.getLastKnownPositionAsync({ maxAge: 15000 }).catch(() => null);
      if (!position?.coords) {
        position = await Promise.race<Location.LocationObject | null>([
          Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
          new Promise<null>((resolve) => {
            timer = setTimeout(() => resolve(null), 5000);
          }),
        ]);
      }
      if (!position?.coords) {
        position = await Location.getLastKnownPositionAsync().catch(() => null);
      }

      if (!position?.coords) {
        Alert.alert(
          'Không thể lấy vị trí',
          'Không xác định được vị trí hiện tại của điện thoại. Vui lòng bật GPS và thử lại.',
        );
        return;
      }

      const { latitude, longitude } = position.coords;
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        Alert.alert('Không thể lấy vị trí', 'Tọa độ vị trí không hợp lệ. Vui lòng thử lại.');
        return;
      }

      const nextUserRegion: MapRegion = {
        latitude,
        longitude,
        latitudeDelta: 0.012,
        longitudeDelta: 0.012,
      };
      cachedUserRegion = {
        latitude,
        longitude,
        latitudeDelta: USER_REGION_DELTA,
        longitudeDelta: USER_REGION_DELTA,
      };
      setUserRegion(cachedUserRegion);
      setRegion(nextUserRegion);
      if (clearSelection) setSelectedClusterId(null);
      targetRef.current?.animateToRegion(nextUserRegion, 260);
    } catch {
      Alert.alert(
        'Không thể lấy vị trí',
        'Đã xảy ra lỗi khi lấy vị trí hiện tại. Vui lòng thử lại.',
      );
    } finally {
      if (timer) clearTimeout(timer);
      setLocating(false);
    }
  };

  const zoomIntoCluster = (c: SpendingCluster, targetRef: React.RefObject<any>) => {
    selection();
    const nextRegion: MapRegion = {
      latitude: c.lat,
      longitude: c.lng,
      latitudeDelta: Math.max(0.0025, region.latitudeDelta * 0.35),
      longitudeDelta: Math.max(0.0025, region.longitudeDelta * 0.35),
    };
    setRegion(nextRegion);
    targetRef.current?.animateToRegion(nextRegion, 260);
  };

  const renderLocateButton = (targetRef: React.RefObject<any>, isFullscreen: boolean) => (
    <TouchableOpacity
      onPress={() => handleLocateMe(targetRef, isFullscreen)}
      disabled={locating}
      activeOpacity={0.75}
      hitSlop={6}
      accessibilityLabel="Về vị trí hiện tại"
      style={[
        styles.resetZoomBtn,
        {
          top: isFullscreen ? 12 : 10,
          right: isFullscreen ? 12 : 10,
          backgroundColor: theme.card,
          borderColor: theme.border,
        },
      ]}
    >
      {locating ? (
        <ActivityIndicator size="small" color={theme.primary} />
      ) : (
        <Ionicons name="locate-outline" size={18} color={theme.text} />
      )}
    </TouchableOpacity>
  );

  const renderMarkers = (isFullscreen: boolean) =>
    clusters.map((c) => {
      const ratio = Math.sqrt(c.total / maxTotal);
      const isMixed = c.incomeTotal > 0 && c.expenseTotal > 0;
      const isIncomeOnly = c.incomeTotal > 0 && c.expenseTotal === 0;
      const size = isMixed
        ? Math.round(36 + ratio * 18) // 36px -> 54px (đủ 2 nửa trên/dưới rõ nét)
        : Math.round(28 + ratio * 18); // 28px -> 46px (gọn hơn)
      const fontSize = isMixed
        ? size >= 46
          ? 9.5
          : 8.5
        : size >= 40
          ? 10
          : 9;
      const isSelected = c.id === selectedClusterId;
      const singleColor = isIncomeOnly ? theme.income : theme.expense;
      const haloColor = isMixed
        ? isSelected
          ? 'rgba(15,23,42,0.30)'
          : 'rgba(15,23,42,0.16)'
        : singleColor + (isSelected ? '48' : '26');

      return (
        <NativeMarker
          key={c.id}
          coordinate={{ latitude: c.lat, longitude: c.lng }}
          anchor={{ x: 0.5, y: 0.5 }}
          onPress={() => {
            selection();
            setSelectedClusterId(c.id);
            if (!isFullscreen) setFullOpen(true);
          }}
        >
          <View
            style={{
              width: size + 8,
              height: size + 8,
              borderRadius: (size + 8) / 2,
              backgroundColor: haloColor,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {isMixed ? (
              <View
                style={{
                  width: size,
                  height: size,
                  borderRadius: size / 2,
                  borderWidth: isSelected ? 2.5 : 1.5,
                  borderColor: '#fff',
                  overflow: 'hidden',
                }}
              >
                <View
                  style={{
                    flex: 1,
                    width: '100%',
                    backgroundColor: theme.income,
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingHorizontal: 3,
                    paddingTop: 1,
                    borderBottomWidth: 1,
                    borderBottomColor: 'rgba(255,255,255,0.75)',
                  }}
                >
                  <Text
                    style={{
                      color: '#fff',
                      fontSize,
                      fontWeight: '800',
                      fontVariant: ['tabular-nums'],
                    }}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.65}
                  >
                    {fmtCompact(c.incomeTotal)}
                  </Text>
                </View>
                <View
                  style={{
                    flex: 1,
                    width: '100%',
                    backgroundColor: theme.expense,
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingHorizontal: 3,
                    paddingBottom: 1,
                  }}
                >
                  <Text
                    style={{
                      color: '#fff',
                      fontSize,
                      fontWeight: '800',
                      fontVariant: ['tabular-nums'],
                    }}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.65}
                  >
                    {fmtCompact(c.expenseTotal)}
                  </Text>
                </View>
              </View>
            ) : (
              <View
                style={{
                  width: size,
                  height: size,
                  borderRadius: size / 2,
                  backgroundColor: singleColor,
                  borderWidth: isSelected ? 2.5 : 1.5,
                  borderColor: '#fff',
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: 3,
                  shadowColor: '#000',
                  shadowOpacity: 0.22,
                  shadowRadius: 3,
                  shadowOffset: { width: 0, height: 1.5 },
                  elevation: 4,
                }}
              >
                <Text
                  style={{
                    color: '#fff',
                    fontSize,
                    fontWeight: '800',
                    fontVariant: ['tabular-nums'],
                  }}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.65}
                >
                  {fmtCompact(isIncomeOnly ? c.incomeTotal : c.expenseTotal)}
                </Text>
              </View>
            )}
          </View>
        </NativeMarker>
      );
    });

  const renderSelectedDetail = (mapRefObj: React.RefObject<any>, isFullscreen: boolean) => {
    if (!selectedCluster) return null;
    return (
      <View
        style={{
          marginTop: isFullscreen ? 0 : 12,
          paddingTop: isFullscreen ? 0 : 12,
          borderTopWidth: isFullscreen ? 0 : 1,
          borderTopColor: theme.border,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
          <View style={{ flex: 1, marginRight: 8 }}>
            <Text style={{ color: theme.text, fontWeight: '800', fontSize: 14 }} numberOfLines={1}>
              {selectedCluster.label}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 2 }}>
              {selectedCluster.incomeTotal > 0 && (
                <Text style={{ color: theme.income, fontWeight: '800', fontSize: 13, fontVariant: ['tabular-nums'] }}>
                  +{formatVND(selectedCluster.incomeTotal)}
                </Text>
              )}
              {selectedCluster.expenseTotal > 0 && (
                <Text style={{ color: theme.expense, fontWeight: '800', fontSize: 13, fontVariant: ['tabular-nums'] }}>
                  -{formatVND(selectedCluster.expenseTotal)}
                </Text>
              )}
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {selectedCluster.txs.length > 1 && region.latitudeDelta > 0.004 && (
              <TouchableOpacity
                onPress={() => zoomIntoCluster(selectedCluster, mapRefObj)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  backgroundColor: theme.primarySoft,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 10,
                }}
              >
                <Ionicons name="add-circle-outline" size={14} color={theme.primary} />
                <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '700' }}>Phóng to</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={() => setSelectedClusterId(null)}
              hitSlop={8}
              style={{ padding: 4 }}
            >
              <Ionicons name="close-circle" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>
        </View>
        <ScrollView style={{ maxHeight: isFullscreen ? 200 : 220 }} nestedScrollEnabled>
          {selectedCluster.txs.map((tx, idx) => (
            <View
              key={tx.id}
              style={
                idx > 0
                  ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }
                  : undefined
              }
            >
              <TransactionItem
                tx={tx}
                onPress={() => {
                  if (isFullscreen) setFullOpen(false);
                  onPressTx(tx);
                }}
              />
            </View>
          ))}
        </ScrollView>
      </View>
    );
  };

  return (
    <Pressable
      onPress={handleOpenFullscreen}
      disabled={!canExpand}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: theme.card,
          borderColor: theme.border,
          opacity: canExpand && pressed ? 0.94 : 1,
        },
      ]}
    >
      <View style={styles.headerRow}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={[styles.title, { color: theme.text }]}>Bản đồ thu - chi</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: theme.income }} />
              <Text style={{ color: theme.textSecondary, fontSize: 11, fontWeight: '700' }}>Thu</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: theme.expense }} />
              <Text style={{ color: theme.textSecondary, fontSize: 11, fontWeight: '700' }}>Chi</Text>
            </View>
          </View>
        </View>
      </View>

      {locatedTxs.length === 0 ? (
        <Text style={{ color: theme.textSecondary, fontSize: 13, textAlign: 'center', paddingVertical: 18 }}>
          Chưa có giao dịch có vị trí trong tháng này
        </Text>
      ) : !NativeMapView || !NativeMarker ? (
        <Text style={{ color: theme.textSecondary, fontSize: 13, textAlign: 'center', paddingVertical: 18 }}>
          Bản đồ bong bóng ({locatedTxs.length} điểm) hiển thị trực tiếp trên iPhone
        </Text>
      ) : (
        <View
          style={[styles.mapWrap, { borderColor: theme.border }]}
          onStartShouldSetResponder={() => true}
        >
          <NativeMapView
            ref={inlineMapRef}
            style={{ flex: 1 }}
            region={region}
            onRegionChangeComplete={(r: MapRegion) => setRegion(r)}
            showsUserLocation
            pitchEnabled={false}
            rotateEnabled={false}
          >
            {renderMarkers(false)}
          </NativeMapView>
          {renderLocateButton(inlineMapRef, false)}
        </View>
      )}

      {/* Fullscreen interactive map modal */}
      <Modal
        visible={fullOpen}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setFullOpen(false)}
      >
        <View style={{ flex: 1, backgroundColor: theme.bg, paddingTop: Math.max(insets.top, 12) }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 16,
              paddingVertical: 10,
              borderBottomWidth: 1,
              borderColor: theme.border,
            }}
          >
            <TouchableOpacity
              onPress={() => setFullOpen(false)}
              hitSlop={10}
              style={{ backgroundColor: theme.cardSoft, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 14 }}
            >
              <Text style={{ color: theme.primary, fontSize: 14, fontWeight: '700' }}>Đóng</Text>
            </TouchableOpacity>
            <Text style={{ fontWeight: '800', fontSize: 17, color: theme.text }}>
              Bản đồ thu - chi
            </Text>
            <TouchableOpacity
              onPress={() => handleResetZoom(fullMapRef, true)}
              hitSlop={10}
              style={{ backgroundColor: theme.primarySoft, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 14 }}
            >
              <Text style={{ color: theme.primary, fontSize: 13, fontWeight: '700' }}>Vừa khung</Text>
            </TouchableOpacity>
          </View>

          <View style={{ flex: 1, position: 'relative' }}>
            {NativeMapView && NativeMarker && (
              <NativeMapView
                ref={fullMapRef}
                style={{ flex: 1 }}
                initialRegion={region}
                onRegionChangeComplete={(r: MapRegion) => setRegion(r)}
                showsUserLocation
                pitchEnabled={false}
              >
                {renderMarkers(true)}
              </NativeMapView>
            )}
            {NativeMapView && NativeMarker && renderLocateButton(fullMapRef, true)}

            {selectedCluster && (
              <View
                style={{
                  position: 'absolute',
                  left: 14,
                  right: 14,
                  bottom: Math.max(insets.bottom, 16),
                  backgroundColor: theme.card,
                  borderRadius: 22,
                  padding: 14,
                  borderWidth: 1,
                  borderColor: theme.border,
                  shadowColor: '#000',
                  shadowOpacity: 0.2,
                  shadowRadius: 12,
                  shadowOffset: { width: 0, height: 4 },
                  elevation: 6,
                }}
              >
                {renderSelectedDetail(fullMapRef, true)}
              </View>
            )}
          </View>
        </View>
      </Modal>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    padding: 16,
    marginTop: 12,
    borderWidth: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  title: {
    fontWeight: '800',
    fontSize: 16,
  },
  mapWrap: {
    height: 240,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    position: 'relative',
  },
  resetZoomBtn: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
});

export default SpendingMapCard;
