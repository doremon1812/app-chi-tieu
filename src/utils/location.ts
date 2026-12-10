import * as Location from 'expo-location';
import { Linking, Platform } from 'react-native';

export interface ResolvedLocation {
  name: string;
  lat: number;
  lng: number;
}

function formatVietnameseAddress(addr: Location.LocationGeocodedAddress): string {
  const streetNum = addr.streetNumber?.trim() || '';
  const street = addr.street?.trim() || '';
  let streetLine = '';
  if (streetNum && street) {
    streetLine = street.toLowerCase().startsWith(streetNum.toLowerCase())
      ? street
      : `${streetNum} ${street}`;
  } else {
    streetLine = street || streetNum || addr.name?.trim() || '';
  }

  const rawParts = [
    streetLine,
    addr.district?.trim() || '',
    addr.subregion?.trim() || '',
    addr.city?.trim() || addr.region?.trim() || '',
  ].filter(Boolean);

  const uniqueParts: string[] = [];
  for (const part of rawParts) {
    const lower = part.toLowerCase();
    if (!uniqueParts.some((existing) => existing.toLowerCase() === lower)) {
      uniqueParts.push(part);
    }
  }

  return uniqueParts.slice(0, 3).join(', ');
}

export async function reverseGeocodeCoords(lat: number, lng: number): Promise<string> {
  if (Platform.OS === 'web') return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  try {
    const results = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
    if (results.length > 0) {
      const formatted = formatVietnameseAddress(results[0]);
      if (formatted) return formatted;
    }
  } catch {
    // fallback below
  }
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

function approxDistanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = (lat2 - lat1) * 111320;
  const dLng = (lng2 - lng1) * 111320 * Math.cos((lat1 * Math.PI) / 180);
  return Math.hypot(dLat, dLng);
}

export async function findNearbyPlaces(
  lat: number,
  lng: number,
  radiusMeters = 65,
): Promise<ResolvedLocation[]> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const query =
      `[out:json][timeout:4];` +
      `(` +
      `node["name"]["amenity"](around:${radiusMeters},${lat},${lng});` +
      `node["name"]["shop"](around:${radiusMeters},${lat},${lng});` +
      `node["name"]["tourism"](around:${radiusMeters},${lat},${lng});` +
      `node["name"]["leisure"](around:${radiusMeters},${lat},${lng});` +
      `way["name"]["amenity"](around:${radiusMeters},${lat},${lng});` +
      `way["name"]["shop"](around:${radiusMeters},${lat},${lng});` +
      `way["name"]["building"](around:${radiusMeters},${lat},${lng});` +
      `);` +
      `out center 15;`;

    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'User-Agent': 'SoChiTieuApp/1.0',
      },
      body: `data=${encodeURIComponent(query)}`,
    });
    if (!res.ok) return [];

    const json = (await res.json()) as {
      elements?: Array<{
        lat?: number;
        lon?: number;
        center?: { lat?: number; lon?: number };
        tags?: { name?: string };
      }>;
    };

    const raw: Array<ResolvedLocation & { dist: number }> = [];
    const seen = new Set<string>();
    for (const el of json.elements ?? []) {
      const name = el.tags?.name?.trim();
      const pLat = el.lat ?? el.center?.lat;
      const pLng = el.lon ?? el.center?.lon;
      if (!name || typeof pLat !== 'number' || typeof pLng !== 'number') continue;
      if (!Number.isFinite(pLat) || !Number.isFinite(pLng)) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      raw.push({
        name,
        lat: pLat,
        lng: pLng,
        dist: approxDistanceMeters(lat, lng, pLat, pLng),
      });
    }

    raw.sort((a, b) => a.dist - b.dist);
    return raw.slice(0, 6).map(({ name, lat: pLat, lng: pLng }) => ({ name, lat: pLat, lng: pLng }));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function searchLocations(query: string): Promise<ResolvedLocation[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  // 1. Tìm qua OpenStreetMap Nominatim (ưu tiên tiếng Việt, hỗ trợ tên quán/địa danh/đường phố)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=6&countrycodes=vn&accept-language=vi&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'SoChiTieuApp/1.0',
      },
    });
    clearTimeout(timer);
    if (res.ok) {
      const json = (await res.json()) as Array<{
        lat?: string;
        lon?: string;
        display_name?: string;
        name?: string;
      }>;
      const mapped: ResolvedLocation[] = [];
      for (const item of json) {
        const lat = Number(item.lat);
        const lng = Number(item.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        const parts = (item.display_name || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        const shortName = parts.slice(0, 3).join(', ') || item.name?.trim() || q;
        mapped.push({ name: shortName, lat, lng });
      }
      if (mapped.length > 0) return mapped;
    }
  } catch {
    // Fallback to native geocoder below
  }

  // 2. Fallback: native Apple/Android geocoder
  if (Platform.OS !== 'web') {
    try {
      const results = await Location.geocodeAsync(q);
      const out: ResolvedLocation[] = [];
      for (const item of results.slice(0, 5)) {
        if (!Number.isFinite(item.latitude) || !Number.isFinite(item.longitude)) continue;
        const name = await reverseGeocodeCoords(item.latitude, item.longitude);
        out.push({ name: name || q, lat: item.latitude, lng: item.longitude });
      }
      return out;
    } catch {
      return [];
    }
  }

  return [];
}

export async function getCurrentLocation(timeoutMs = 4500): Promise<ResolvedLocation | null> {
  if (Platform.OS === 'web') return null;

  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== 'granted') return null;

    const position = await Promise.race<Location.LocationObject | null>([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), timeoutMs);
      }),
    ]);

    if (!position?.coords) return null;
    const { latitude: lat, longitude: lng } = position.coords;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

    let name = '';
    try {
      const results = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
      if (results.length > 0) {
        name = formatVietnameseAddress(results[0]);
      }
    } catch {
      // Fall back to coordinate string below
    }

    if (!name) {
      name = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    }

    return { name, lat, lng };
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function buildGoogleMapsUrl(
  lat?: number | null,
  lng?: number | null,
  name?: string,
): string | null {
  if (typeof lat === 'number' && Number.isFinite(lat) && typeof lng === 'number' && Number.isFinite(lng)) {
    return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  }
  const trimmed = name?.trim();
  if (trimmed) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(trimmed)}`;
  }
  return null;
}

export async function openInGoogleMaps(
  lat?: number | null,
  lng?: number | null,
  name?: string,
): Promise<void> {
  const url = buildGoogleMapsUrl(lat, lng, name);
  if (!url) return;
  try {
    await Linking.openURL(url);
  } catch {
    // Ignore errors when unable to open Maps URL
  }
}
