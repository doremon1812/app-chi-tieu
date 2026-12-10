import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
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
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { getSavedLocations, SavedLocationItem } from '../db/database';
import {
  findNearbyPlaces,
  getCurrentLocation,
  ResolvedLocation,
  reverseGeocodeCoords,
  searchLocations,
} from '../utils/location';
import { selection } from '../utils/haptics';
import KeyboardDoneButton from './KeyboardDoneButton';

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
  const [nearbyPlaces, setNearbyPlaces] = useState<ResolvedLocation[]>([]);
  const [loadingNearby, setLoadingNearby] = useState(false);
  const [savedLocations, setSavedLocations] = useState<SavedLocationItem[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<ResolvedLocation[]>([]);
  const [searchEmpty, setSearchEmpty] = useState(false);
  const searchSeqRef = useRef(0);

  const resolvePinAddress = async (lat: number, lng: number, skipReverseGeocode = false) => {
    const seq = ++geocodeSeqRef.current;
    if (!skipReverseGeocode) setResolving(true);
    setLoadingNearby(true);
    setNearbyPlaces([]);

    const geoPromise = skipReverseGeocode
      ? Promise.resolve<string | null>(null)
      : reverseGeocodeCoords(lat, lng);
    const nearbyPromise = findNearbyPlaces(lat, lng, 65);

    geoPromise.then((name) => {
      if (seq === geocodeSeqRef.current) {
        if (name != null) setAddress(name);
        setResolving(false);
      }
    });

    nearbyPromise.then((places) => {
      if (seq === geocodeSeqRef.current) {
        setNearbyPlaces(places);
        setLoadingNearby(false);
      }
    });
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
    setSearchQuery('');
    setSearchResults([]);
    setSearchEmpty(false);
    setSearching(false);
    getSavedLocations(12)
      .then((list) => {
        if (!cancelled) setSavedLocations(list);
      })
      .catch(() => {});
    if (
      typeof initialLat === 'number' &&
      Number.isFinite(initialLat) &&
      typeof initialLng === 'number' &&
      Number.isFinite(initialLng)
    ) {
      setCoords({ lat: initialLat, lng: initialLng });
      setAddress(initialName || `${initialLat.toFixed(5)}, ${initialLng.toFixed(5)}`);
      void resolvePinAddress(initialLat, initialLng, Boolean(initialName));
      return;
    }

    setCoords(DEFAULT_COORDS);
    setAddress('');
    setNearbyPlaces([]);
    setLocating(true);
    getCurrentLocation(4500)
      .then((loc) => {
        if (cancelled || !loc) return;
        setCoords({ lat: loc.lat, lng: loc.lng });
        setAddress(loc.name);
        animateTo(loc.lat, loc.lng);
        void resolvePinAddress(loc.lat, loc.lng, true);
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
    Keyboard.dismiss();
    setSearchResults([]);
    setSearchEmpty(false);
    setCoords({ lat, lng });
    void resolvePinAddress(lat, lng);
  };

  const handleSearch = async () => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearchEmpty(false);
      return;
    }
    const seq = ++searchSeqRef.current;
    setSearching(true);
    setSearchEmpty(false);
    try {
      const results = await searchLocations(q);
      if (seq !== searchSeqRef.current) return;
      setSearchResults(results);
      setSearchEmpty(results.length === 0);
    } finally {
      if (seq === searchSeqRef.current) setSearching(false);
    }
  };

  const handlePickSearchResult = (item: ResolvedLocation) => {
    selection();
    Keyboard.dismiss();
    setCoords({ lat: item.lat, lng: item.lng });
    setAddress(item.name);
    setSearchQuery(item.name);
    setSearchResults([]);
    setSearchEmpty(false);
    animateTo(item.lat, item.lng);
  };

  const matchedSavedLocations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return savedLocations.filter((loc) => loc.name.toLowerCase().includes(q)).slice(0, 4);
  }, [savedLocations, searchQuery]);

  const quickChips = useMemo(() => {
    const list: Array<ResolvedLocation & { kind: 'nearby' | 'saved' }> = [];
    const seen = new Set<string>();
    for (const p of nearbyPlaces) {
      const key = p.name.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      list.push({ ...p, kind: 'nearby' });
    }
    for (const s of savedLocations) {
      const key = s.name.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      list.push({ name: s.name, lat: s.lat, lng: s.lng, kind: 'saved' });
    }
    return list;
  }, [nearbyPlaces, savedLocations]);

  const handleLocateMe = async () => {
    setLocating(true);
    try {
      const loc = await getCurrentLocation(5000);
      if (loc) {
        selection();
        setCoords({ lat: loc.lat, lng: loc.lng });
        setAddress(loc.name);
        animateTo(loc.lat, loc.lng);
        void resolvePinAddress(loc.lat, loc.lng, true);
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
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: theme.bg, paddingTop: Math.max(insets.top, 12) }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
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

        {/* Search bar */}
        <View
          style={{
            paddingHorizontal: 14,
            paddingVertical: 10,
            backgroundColor: theme.bg,
            borderBottomWidth: 1,
            borderColor: theme.border,
            zIndex: 20,
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: theme.card,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: theme.border,
              paddingLeft: 12,
              paddingRight: 6,
              height: 44,
              gap: 8,
            }}
          >
            <Ionicons name="search" size={18} color={theme.textSecondary} />
            <TextInput
              value={searchQuery}
              onChangeText={(txt) => {
                setSearchQuery(txt);
                if (!txt.trim()) {
                  setSearchResults([]);
                  setSearchEmpty(false);
                }
              }}
              placeholder="Tìm địa chỉ, quán cà phê, địa điểm..."
              placeholderTextColor={theme.textSecondary}
              returnKeyType="search"
              onSubmitEditing={handleSearch}
              style={{
                flex: 1,
                color: theme.text,
                fontSize: 14,
                fontWeight: '600',
                paddingVertical: 6,
              }}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={() => {
                  setSearchQuery('');
                  setSearchResults([]);
                  setSearchEmpty(false);
                }}
                hitSlop={8}
                style={{ padding: 4 }}
              >
                <Ionicons name="close-circle" size={18} color={theme.textSecondary} />
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={handleSearch}
              disabled={searching}
              activeOpacity={0.8}
              style={{
                backgroundColor: theme.primary,
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 10,
              }}
            >
              {searching ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={{ color: '#fff', fontSize: 13, fontWeight: '700' }}>Tìm</Text>
              )}
            </TouchableOpacity>
          </View>

          {(matchedSavedLocations.length > 0 || searchResults.length > 0 || searchEmpty) && (
            <View
              style={{
                marginTop: 8,
                backgroundColor: theme.card,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: theme.border,
                maxHeight: 240,
                overflow: 'hidden',
              }}
            >
              {matchedSavedLocations.length === 0 && searchResults.length === 0 && searchEmpty ? (
                <View style={{ padding: 12 }}>
                  <Text style={{ color: theme.textSecondary, fontSize: 13, textAlign: 'center' }}>
                    Không tìm thấy trên bản đồ — bạn vẫn có thể nhập tay tên vị trí bên dưới
                  </Text>
                </View>
              ) : (
                <ScrollView keyboardShouldPersistTaps="handled" nestedScrollEnabled>
                  {matchedSavedLocations.map((item, idx) => (
                    <TouchableOpacity
                      key={`saved-${item.name}-${idx}`}
                      onPress={() => handlePickSearchResult(item)}
                      activeOpacity={0.7}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        paddingHorizontal: 12,
                        paddingVertical: 11,
                        gap: 10,
                        borderTopWidth: idx > 0 ? 1 : 0,
                        borderTopColor: theme.border,
                      }}
                    >
                      <Ionicons name="bookmark-outline" size={17} color={theme.primary} />
                      <Text style={{ flex: 1, color: theme.text, fontSize: 13.5, fontWeight: '600' }} numberOfLines={2}>
                        {item.name}
                      </Text>
                      <Text style={{ color: theme.textSecondary, fontSize: 11, fontWeight: '700' }}>Hay ghé</Text>
                    </TouchableOpacity>
                  ))}
                  {searchResults.map((item, idx) => (
                    <TouchableOpacity
                      key={`${item.lat}-${item.lng}-${idx}`}
                      onPress={() => handlePickSearchResult(item)}
                      activeOpacity={0.7}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        paddingHorizontal: 12,
                        paddingVertical: 11,
                        gap: 10,
                        borderTopWidth: idx > 0 || matchedSavedLocations.length > 0 ? 1 : 0,
                        borderTopColor: theme.border,
                      }}
                    >
                      <Ionicons name="location-outline" size={18} color={theme.primary} />
                      <Text style={{ flex: 1, color: theme.text, fontSize: 13.5, fontWeight: '600' }} numberOfLines={2}>
                        {item.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}
            </View>
          )}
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
              bottom: Math.max(insets.bottom, 16) + (quickChips.length > 0 || loadingNearby ? 204 : 162),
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
            {(loadingNearby || quickChips.length > 0) && (
              <View style={{ marginBottom: 10 }}>
                {loadingNearby && quickChips.length === 0 ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <ActivityIndicator size="small" color={theme.primary} />
                    <Text style={{ fontSize: 12, color: theme.textSecondary, fontWeight: '600' }}>
                      Đang tìm quán/địa điểm gần điểm chạm...
                    </Text>
                  </View>
                ) : (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={{ gap: 8 }}
                  >
                    {quickChips.map((place, idx) => {
                      const active = address.trim().toLowerCase() === place.name.toLowerCase();
                      const iconName = place.kind === 'nearby' ? 'storefront-outline' : 'bookmark-outline';
                      return (
                        <TouchableOpacity
                          key={`${place.kind}-${place.name}-${idx}`}
                          onPress={() => {
                            selection();
                            Keyboard.dismiss();
                            setCoords({ lat: place.lat, lng: place.lng });
                            setAddress(place.name);
                            animateTo(place.lat, place.lng);
                          }}
                          activeOpacity={0.75}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 5,
                            paddingHorizontal: 11,
                            paddingVertical: 6,
                            borderRadius: 999,
                            backgroundColor: active
                              ? theme.primary
                              : place.kind === 'nearby'
                                ? theme.primarySoft
                                : theme.cardSoft,
                            borderWidth: 1,
                            borderColor: active ? theme.primary : theme.border,
                          }}
                        >
                          <Ionicons
                            name={iconName}
                            size={13}
                            color={active ? '#fff' : place.kind === 'nearby' ? theme.primary : theme.textSecondary}
                          />
                          <Text
                            style={{
                              fontSize: 12.5,
                              fontWeight: '700',
                              color: active ? '#fff' : place.kind === 'nearby' ? theme.primary : theme.text,
                            }}
                            numberOfLines={1}
                          >
                            {place.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                )}
              </View>
            )}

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
                <Text style={{ fontSize: 11, fontWeight: '700', color: theme.textSecondary, marginBottom: 4 }}>
                  TÊN VỊ TRÍ (CÓ THỂ NHẬP TAY)
                </Text>
                {resolving ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6, gap: 6 }}>
                    <ActivityIndicator size="small" color={theme.primary} />
                    <Text style={{ fontSize: 13, color: theme.textSecondary }}>Đang xác định địa chỉ...</Text>
                  </View>
                ) : (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      backgroundColor: theme.cardSoft,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: theme.border,
                      paddingHorizontal: 10,
                      minHeight: 38,
                    }}
                  >
                    <TextInput
                      value={address}
                      onChangeText={setAddress}
                      placeholder="Nhập tên địa điểm hoặc địa chỉ..."
                      placeholderTextColor={theme.textSecondary}
                      returnKeyType="done"
                      onSubmitEditing={() => Keyboard.dismiss()}
                      style={{
                        flex: 1,
                        fontSize: 14,
                        fontWeight: '700',
                        color: theme.text,
                        paddingVertical: 6,
                      }}
                    />
                    {address.length > 0 && (
                      <TouchableOpacity onPress={() => setAddress('')} hitSlop={8} style={{ paddingLeft: 6 }}>
                        <Ionicons name="close-circle" size={17} color={theme.textSecondary} />
                      </TouchableOpacity>
                    )}
                  </View>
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
        <KeyboardDoneButton />
      </KeyboardAvoidingView>
    </Modal>
  );
}
