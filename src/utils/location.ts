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
