import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { getCurrentLocation, ResolvedLocation, reverseGeocodeCoords } from '../utils/location';
import { selection } from '../utils/haptics';

const DEFAULT_COORDS = { lat: 10.7769, lng: 106.7009 }; // TP.HCM fallback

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

interface Props {
  visible: boolean;
  initialLat: number | null;
  initialLng: number | null;
  initialName: string;
  onClose: () => void;
  onConfirm: (loc: ResolvedLocation) => void;
}

export default function LocationPickerModal({
  visible,
  initialLat,
  initialLng,
  initialName,
  onClose,
  onConfirm,
}: Props) {
  const { theme } = useApp();
  const insets = useSafeAreaInsets();
  const mapRef = useRef<any>(null);
  const geocodeSeqRef = useRef(0);

  const [coords, setCoords] = useState<{ lat: number; lng: number }>(DEFAULT_COORDS);
  const [address, setAddress] = useState('');
  const [resolving, setResolving] = useState(false);
  const [locating, setLocating] = useState(false);

  const resolvePinAddress = async (lat: number, lng: number) => {
    const seq = ++geocodeSeqRef.current;
    setResolving(true);
    const name = await reverseGeocodeCoords(lat, lng);
    if (seq === geocodeSeqRef.current) {
      setAddress(name);
      setResolving(false);
    }
  };

  const animateTo = (lat: number, lng: number) => {
    mapRef.current?.animateToRegion(
      {
        latitude: lat,
        longitude: lng,
        latitudeDelta: 0.006,
        longitudeDelta: 0.006,
      },
      280,
    );
  };

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    if (
      typeof initialLat === 'number' &&
      Number.isFinite(initialLat) &&
      typeof initialLng === 'number' &&
      Number.isFinite(initialLng)
    ) {
      setCoords({ lat: initialLat, lng: initialLng });
      setAddress(initialName || `${initialLat.toFixed(5)}, ${initialLng.toFixed(5)}`);
      if (!initialName) {
        void resolvePinAddress(initialLat, initialLng);
      }
      return;
    }

    setCoords(DEFAULT_COORDS);
    setAddress('');
    setLocating(true);
    getCurrentLocation(4500)
      .then((loc) => {
        if (cancelled || !loc) return;
        setCoords({ lat: loc.lat, lng: loc.lng });
        setAddress(loc.name);
        animateTo(loc.lat, loc.lng);
      })
      .finally(() => {
        if (!cancelled) setLocating(false);
      });

    return () => {
      cancelled = true;
    };
  }, [visible, initialLat, initialLng, initialName]);

  const handleSelectCoords = (lat: number, lng: number) => {
    selection();
    setCoords({ lat, lng });
    void resolvePinAddress(lat, lng);
  };

  const handleLocateMe = async () => {
    setLocating(true);
    try {
      const loc = await getCurrentLocation(5000);
      if (loc) {
        selection();
        setCoords({ lat: loc.lat, lng: loc.lng });
        setAddress(loc.name);
        animateTo(loc.lat, loc.lng);
      }
    } finally {
      setLocating(false);
    }
  };

  const handleConfirm = () => {
    const finalName = address.trim() || `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`;
    onConfirm({ name: finalName, lat: coords.lat, lng: coords.lng });
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: theme.bg, paddingTop: Math.max(insets.top, 12) }}>
        {/* Header */}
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
            onPress={onClose}
            hitSlop={10}
            style={{ backgroundColor: theme.cardSoft, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 14 }}
          >
            <Text style={{ color: theme.primary, fontSize: 14, fontWeight: '700' }}>Hủy</Text>
          </TouchableOpacity>
          <Text style={{ fontWeight: '800', fontSize: 17, color: theme.text }}>Chọn vị trí</Text>
          <TouchableOpacity
            onPress={handleConfirm}
            hitSlop={10}
            style={{ backgroundColor: theme.primary, paddingHorizontal: 16, paddingVertical: 7, borderRadius: 14 }}
          >
            <Text style={{ color: '#fff', fontSize: 14, fontWeight: '700' }}>Xong</Text>
          </TouchableOpacity>
        </View>

        {/* Map area */}
        <View style={{ flex: 1, position: 'relative' }}>
          {NativeMapView && NativeMarker ? (
            <NativeMapView
              ref={mapRef}
              style={{ flex: 1 }}
              showsUserLocation
              initialRegion={{
                latitude: coords.lat,
                longitude: coords.lng,
                latitudeDelta: 0.008,
                longitudeDelta: 0.008,
              }}
              onPress={(e: any) => {
                const c = e?.nativeEvent?.coordinate;
                if (c && Number.isFinite(c.latitude) && Number.isFinite(c.longitude)) {
                  handleSelectCoords(c.latitude, c.longitude);
                }
              }}
            >
              <NativeMarker
                draggable
                coordinate={{ latitude: coords.lat, longitude: coords.lng }}
                pinColor={theme.primary}
                onDragEnd={(e: any) => {
                  const c = e?.nativeEvent?.coordinate;
                  if (c && Number.isFinite(c.latitude) && Number.isFinite(c.longitude)) {
                    handleSelectCoords(c.latitude, c.longitude);
                  }
                }}
              />
            </NativeMapView>
          ) : (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
              <Ionicons name="map-outline" size={44} color={theme.textSecondary} />
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15, marginTop: 12, textAlign: 'center' }}>
                Bản đồ tương tác hoạt động trực tiếp trên iPhone
              </Text>
              <Text style={{ color: theme.textSecondary, fontSize: 13, marginTop: 6, textAlign: 'center' }}>
                Tọa độ hiện tại: {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
              </Text>
            </View>
          )}

          {/* Tip pill top */}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 12,
              left: 16,
              right: 16,
              alignItems: 'center',
            }}
          >
            <View
              style={{
                backgroundColor: theme.card + 'EB',
                paddingHorizontal: 14,
                paddingVertical: 7,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: theme.border,
              }}
            >
              <Text style={{ color: theme.text, fontSize: 12, fontWeight: '600' }}>
                Chạm hoặc kéo ghim trên bản đồ để chọn địa điểm
              </Text>
            </View>
          </View>

          {/* Floating Locate Me button */}
          <TouchableOpacity
            onPress={handleLocateMe}
            disabled={locating}
            activeOpacity={0.8}
            style={{
              position: 'absolute',
              right: 16,
              bottom: Math.max(insets.bottom, 16) + 148,
              width: 46,
              height: 46,
              borderRadius: 23,
              backgroundColor: theme.card,
              borderWidth: 1,
              borderColor: theme.border,
              alignItems: 'center',
              justifyContent: 'center',
              shadowColor: '#000',
              shadowOpacity: 0.16,
              shadowRadius: 8,
              shadowOffset: { width: 0, height: 3 },
              elevation: 5,
            }}
          >
            {locating ? (
              <ActivityIndicator size="small" color={theme.primary} />
            ) : (
              <Ionicons name="locate" size={22} color={theme.primary} />
            )}
          </TouchableOpacity>

          {/* Bottom address card */}
          <View
            style={{
              position: 'absolute',
              left: 16,
              right: 16,
              bottom: Math.max(insets.bottom, 16),
              backgroundColor: theme.card,
              borderRadius: 22,
              padding: 16,
              borderWidth: 1,
              borderColor: theme.border,
              shadowColor: '#000',
              shadowOpacity: 0.16,
              shadowRadius: 12,
              shadowOffset: { width: 0, height: 4 },
              elevation: 6,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 12,
                  backgroundColor: theme.primarySoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginRight: 10,
                }}
              >
                <Ionicons name="location" size={19} color={theme.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 11, fontWeight: '700', color: theme.textSecondary }}>ĐỊA ĐIỂM ĐÃ CHỌN</Text>
                {resolving ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3, gap: 6 }}>
                    <ActivityIndicator size="small" color={theme.primary} />
                    <Text style={{ fontSize: 13, color: theme.textSecondary }}>Đang xác định địa chỉ...</Text>
                  </View>
                ) : (
                  <Text style={{ fontSize: 14, fontWeight: '700', color: theme.text, marginTop: 2 }} numberOfLines={2}>
                    {address || `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`}
                  </Text>
                )}
              </View>
            </View>

            <TouchableOpacity
              onPress={handleConfirm}
              activeOpacity={0.85}
              style={{
                backgroundColor: theme.primary,
                borderRadius: 14,
                paddingVertical: 13,
                alignItems: 'center',
              }}
            >
              <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>Chọn vị trí này</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}
