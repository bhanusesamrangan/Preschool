export type GeoPermissionState = 'prompt' | 'granted' | 'denied';
export type MobilePlatform = 'ios' | 'android' | 'desktop';

const GRANTED_FALLBACK_KEY = 'sanskar_geo_permission_granted';

export function detectMobilePlatform(): MobilePlatform {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  const isIPadOS =
    navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1;
  if (/iPad|iPhone|iPod/i.test(ua) || isIPadOS) {
    return 'ios';
  }
  if (/Android/i.test(ua)) {
    return 'android';
  }
  return 'desktop';
}

export function getLocationSettingsHelp(
  platform: MobilePlatform = detectMobilePlatform(),
): string {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return 'Mobile browsers require HTTPS for location access. Open this site over HTTPS (not plain HTTP LAN IP) to allow GPS.';
  }
  if (platform === 'ios') {
    return 'On iPhone/iPad: open Settings -> Privacy & Security -> Location Services -> Safari Websites and select "While Using the App", or tap the website settings icon in the address bar -> Location -> Allow.';
  }
  if (platform === 'android') {
    return 'On Android: tap the Tune/Lock icon in the browser address bar -> Permissions -> Location -> Allow, and ensure phone Location is turned on.';
  }
  return 'Location permission is blocked. Open your browser site settings in the address bar, set Location to Allow, and retry.';
}

export function markGeoPermissionGranted(): void {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(GRANTED_FALLBACK_KEY, '1');
  }
}

export function clearGeoPermissionGranted(): void {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(GRANTED_FALLBACK_KEY);
  }
}

export async function checkGeoPermissionState(): Promise<GeoPermissionState> {
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    return 'denied';
  }
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return 'denied';
  }
  if (navigator.permissions && typeof navigator.permissions.query === 'function') {
    try {
      const status = await navigator.permissions.query({ name: 'geolocation' });
      if (status.state === 'granted') {
        markGeoPermissionGranted();
      } else if (status.state === 'denied') {
        clearGeoPermissionGranted();
      }
      return status.state;
    } catch {
      // Safari / older WebKit browsers without geolocation Permissions API
    }
  }
  const remembered =
    typeof window !== 'undefined' &&
    window.localStorage.getItem(GRANTED_FALLBACK_KEY) === '1';
  return remembered ? 'granted' : 'prompt';
}

export function subscribeGeoPermission(
  onChange: (state: GeoPermissionState) => void,
): () => void {
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    onChange('denied');
    return () => undefined;
  }
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    onChange('denied');
    return () => undefined;
  }

  let cancelled = false;
  let statusRef: PermissionStatus | null = null;

  const handleStatusChange = () => {
    if (!statusRef || cancelled) return;
    if (statusRef.state === 'granted') {
      markGeoPermissionGranted();
    } else if (statusRef.state === 'denied') {
      clearGeoPermissionGranted();
    }
    onChange(statusRef.state);
  };

  if (navigator.permissions && typeof navigator.permissions.query === 'function') {
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((status) => {
        if (cancelled) return;
        statusRef = status;
        handleStatusChange();
        status.addEventListener('change', handleStatusChange);
      })
      .catch(() => {
        if (cancelled) return;
        checkGeoPermissionState().then((st) => {
          if (!cancelled) onChange(st);
        });
      });
  } else {
    checkGeoPermissionState().then((st) => {
      if (!cancelled) onChange(st);
    });
  }

  return () => {
    cancelled = true;
    if (statusRef) {
      statusRef.removeEventListener('change', handleStatusChange);
    }
  };
}

export class GeoRequestError extends Error {
  code: 'UNSUPPORTED' | 'PERMISSION_DENIED' | 'UNAVAILABLE';
  constructor(
    code: 'UNSUPPORTED' | 'PERMISSION_DENIED' | 'UNAVAILABLE',
    message: string,
  ) {
    super(message);
    this.code = code;
  }
}

/**
 * Triggers browser geolocation synchronously from a user tap (required on iOS Safari
 * and Android Chrome) with automatic fallback from high-accuracy GPS to Wi-Fi/cell
 * positioning if indoor satellite lock times out.
 */
export function requestCurrentCoords(): Promise<{ latitude: number; longitude: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      reject(
        new GeoRequestError(
          'UNSUPPORTED',
          'Geolocation is not supported by this browser.',
        ),
      );
      return;
    }

    const platform = detectMobilePlatform();

    const handleSuccess = (pos: GeolocationPosition) => {
      markGeoPermissionGranted();
      resolve({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });
    };

    const handleFailure = (err: GeolocationPositionError, isFallback: boolean) => {
      if (err.code === 1) {
        clearGeoPermissionGranted();
        reject(
          new GeoRequestError('PERMISSION_DENIED', getLocationSettingsHelp(platform)),
        );
        return;
      }
      if (!isFallback && (err.code === 2 || err.code === 3)) {
        // Fallback for Android/iOS indoor GPS where high-accuracy times out
        navigator.geolocation.getCurrentPosition(
          handleSuccess,
          (fallbackErr) => handleFailure(fallbackErr, true),
          { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
        );
        return;
      }
      reject(
        new GeoRequestError(
          'UNAVAILABLE',
          'Unable to detect current GPS coordinates. Make sure device Location/GPS is turned on and try again.',
        ),
      );
    };

    navigator.geolocation.getCurrentPosition(
      handleSuccess,
      (err) => handleFailure(err, false),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 },
    );
  });
}

/**
 * Fast live accessibility check (used on app launch/resume) that confirms both
 * browser permission AND device location availability without waiting on cold GPS lock.
 */
export function verifyLocationAccessible(): Promise<{ latitude: number; longitude: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      reject(
        new GeoRequestError(
          'UNSUPPORTED',
          'Geolocation is not supported by this browser.',
        ),
      );
      return;
    }

    const platform = detectMobilePlatform();
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      clearGeoPermissionGranted();
      reject(new GeoRequestError('PERMISSION_DENIED', getLocationSettingsHelp(platform)));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        markGeoPermissionGranted();
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
      },
      (err) => {
        if (err.code === 1) {
          clearGeoPermissionGranted();
          reject(
            new GeoRequestError('PERMISSION_DENIED', getLocationSettingsHelp(platform)),
          );
          return;
        }
        reject(
          new GeoRequestError(
            'UNAVAILABLE',
            'Location access is currently unavailable. Turn on device Location / GPS and allow access to continue.',
          ),
        );
      },
      { enableHighAccuracy: false, timeout: 5000, maximumAge: 60000 },
    );
  });
}

const reverseGeocodeCache = new Map<string, string>();

interface NominatimReverseResponse {
  display_name?: string;
  address?: {
    amenity?: string;
    building?: string;
    house_number?: string;
    road?: string;
    neighbourhood?: string;
    suburb?: string;
    residential?: string;
    quarter?: string;
    city_district?: string;
    city?: string;
    town?: string;
    village?: string;
    state_district?: string;
    state?: string;
    postcode?: string;
  };
}

function formatNominatimAddress(data: NominatimReverseResponse): string | null {
  const addr = data.address;
  if (addr) {
    const street = [addr.house_number, addr.road].filter(Boolean).join(' ').trim();
    const landmark = addr.amenity || addr.building || '';
    const area =
      addr.neighbourhood ||
      addr.suburb ||
      addr.residential ||
      addr.quarter ||
      addr.city_district ||
      '';
    const city = addr.city || addr.town || addr.village || addr.state_district || '';
    const statePin = [addr.state, addr.postcode].filter(Boolean).join(' - ').trim();

    const parts: string[] = [];
    for (const part of [landmark, street, area, city, statePin]) {
      const cleaned = part.trim();
      if (cleaned && !parts.some((p) => p.toLowerCase() === cleaned.toLowerCase())) {
        parts.push(cleaned);
      }
    }
    if (parts.length >= 2) {
      return parts.join(', ');
    }
  }
  return data.display_name?.trim() || null;
}

/**
 * Reverse-geocodes exact latitude/longitude coordinates into a human-readable
 * street/locality address, using Nominatim with a client-side fallback.
 */
export async function reverseGeocodeCoords(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<string | null> {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }
  const cacheKey = `${latitude.toFixed(5)},${longitude.toFixed(5)}`;
  const cached = reverseGeocodeCache.get(cacheKey);
  if (cached) return cached;

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        String(latitude),
      )}&lon=${encodeURIComponent(String(longitude))}&zoom=18&addressdetails=1`,
      {
        signal,
        headers: {
          Accept: 'application/json',
        },
      },
    );
    if (res.ok) {
      const data = (await res.json()) as NominatimReverseResponse;
      const formatted = formatNominatimAddress(data);
      if (formatted) {
        reverseGeocodeCache.set(cacheKey, formatted);
        return formatted;
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
  }

  try {
    const fallbackRes = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(
        String(latitude),
      )}&longitude=${encodeURIComponent(String(longitude))}&localityLanguage=en`,
      { signal },
    );
    if (fallbackRes.ok) {
      const data = (await fallbackRes.json()) as {
        locality?: string;
        city?: string;
        principalSubdivision?: string;
        postcode?: string;
      };
      const parts = [
        data.locality,
        data.city && data.city !== data.locality ? data.city : '',
        data.principalSubdivision,
        data.postcode,
      ]
        .map((p) => (p || '').trim())
        .filter(Boolean);
      if (parts.length > 0) {
        const formatted = parts.join(', ');
        reverseGeocodeCache.set(cacheKey, formatted);
        return formatted;
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
  }

  return null;
}
