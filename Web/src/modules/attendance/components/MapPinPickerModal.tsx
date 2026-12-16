import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Layers, LocateFixed, MapPin, Search } from 'lucide-react';
import { LocationPermissionModal } from '../../../shared/components/LocationPermissionModal';
import {
  GeoPermissionState,
  GeoRequestError,
  requestCurrentCoords,
  reverseGeocodeCoords,
  subscribeGeoPermission,
} from '../../../shared/utils/locationPermission';
import {
  inputClassName,
  Modal,
  primaryButtonClassName,
  secondaryButtonClassName,
} from '../../../shared/components/SharedUI';

const DEFAULT_CAMPUS_CENTER: [number, number] = [18.5204, 73.8567];

function createCustomPinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'custom-campus-map-pin',
    html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
      <div style="width:34px;height:34px;border-radius:9999px;background:#6D28D9;border:3px solid #FFFFFF;box-shadow:0 6px 16px rgba(109,40,217,0.4);display:flex;align-items:center;justify-content:center;color:#FFFFFF;">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
      </div>
      <div style="width:8px;height:8px;margin-top:2px;border-radius:9999px;background:rgba(109,40,217,0.35);"></div>
    </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

export interface MapPinPickerModalProps {
  open: boolean;
  branchName: string;
  initialLat: number | null;
  initialLng: number | null;
  saving?: boolean;
  onClose: () => void;
  onConfirmPin: (coords: { latitude: number; longitude: number }) => Promise<void> | void;
}

export const MapPinPickerModal: React.FC<MapPinPickerModalProps> = ({
  open,
  branchName,
  initialLat,
  initialLng,
  saving = false,
  onClose,
  onConfirmPin,
}) => {
  const startLat = initialLat ?? DEFAULT_CAMPUS_CENTER[0];
  const startLng = initialLng ?? DEFAULT_CAMPUS_CENTER[1];

  const [draftLat, setDraftLat] = useState<number>(startLat);
  const [draftLng, setDraftLng] = useState<number>(startLng);
  const [mapLayer, setMapLayer] = useState<'street' | 'satellite'>('street');
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [geoPermState, setGeoPermState] = useState<GeoPermissionState>('prompt');
  const [permModalOpen, setPermModalOpen] = useState(false);
  const [mapNotice, setMapNotice] = useState<string | null>(null);
  const [resolvedAddress, setResolvedAddress] = useState<string | null>(null);
  const [resolvingAddress, setResolvingAddress] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);

  useEffect(() => {
    if (!open) return;
    return subscribeGeoPermission(setGeoPermState);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const nextLat = initialLat ?? DEFAULT_CAMPUS_CENTER[0];
    const nextLng = initialLng ?? DEFAULT_CAMPUS_CENTER[1];
    setDraftLat(nextLat);
    setDraftLng(nextLng);
    setSearchQuery('');
    setMapNotice(null);
  }, [open, initialLat, initialLng]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setResolvingAddress(true);
      reverseGeocodeCoords(draftLat, draftLng, controller.signal)
        .then((addr) => {
          if (!controller.signal.aborted) {
            setResolvedAddress(addr);
          }
        })
        .catch(() => {
          // Ignore abort / network failure
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setResolvingAddress(false);
          }
        });
    }, 300);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, draftLat, draftLng]);

  useEffect(() => {
    if (!open || !containerRef.current) return;

    const center: [number, number] = [
      initialLat ?? DEFAULT_CAMPUS_CENTER[0],
      initialLng ?? DEFAULT_CAMPUS_CENTER[1],
    ];
    const initialZoom = initialLat !== null && initialLng !== null ? 18 : 13;

    const map = L.map(containerRef.current, {
      center,
      zoom: initialZoom,
      zoomControl: true,
    });
    mapRef.current = map;

    const marker = L.marker(center, {
      draggable: true,
      icon: createCustomPinIcon(),
    }).addTo(map);
    markerRef.current = marker;

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      setDraftLat(Number(pos.lat.toFixed(6)));
      setDraftLng(Number(pos.lng.toFixed(6)));
      setMapNotice(null);
    });

    map.on('click', (ev: L.LeafletMouseEvent) => {
      const nextLat = Number(ev.latlng.lat.toFixed(6));
      const nextLng = Number(ev.latlng.lng.toFixed(6));
      marker.setLatLng([nextLat, nextLng]);
      setDraftLat(nextLat);
      setDraftLng(nextLng);
      setMapNotice(null);
    });

    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 240);

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      window.clearTimeout(timer);
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      tileLayerRef.current = null;
    };
  }, [open, initialLat, initialLng]);

  useEffect(() => {
    const map = mapRef.current;
    if (!open || !map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const url =
      mapLayer === 'satellite'
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    const attribution =
      mapLayer === 'satellite'
        ? 'Tiles &copy; Esri'
        : '&copy; OpenStreetMap contributors';
    const nextTile = L.tileLayer(url, { attribution, maxZoom: 20 }).addTo(map);
    tileLayerRef.current = nextTile;
  }, [open, mapLayer]);

  const movePinTo = (lat: number, lng: number, zoom = 18) => {
    const cleanLat = Number(lat.toFixed(6));
    const cleanLng = Number(lng.toFixed(6));
    setDraftLat(cleanLat);
    setDraftLng(cleanLng);
    if (markerRef.current) {
      markerRef.current.setLatLng([cleanLat, cleanLng]);
    }
    if (mapRef.current) {
      mapRef.current.setView([cleanLat, cleanLng], zoom, { animate: true });
    }
  };

  const handleSearchPlace = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q || searching) return;
    setSearching(true);
    setMapNotice(null);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`,
      );
      if (!res.ok) throw new Error('Search unavailable');
      const items = (await res.json()) as Array<{ lat: string; lon: string; display_name?: string }>;
      if (!items.length) {
        setMapNotice('Location not found. Try a nearby landmark or drag the pin directly.');
        return;
      }
      const nextLat = Number(items[0].lat);
      const nextLng = Number(items[0].lon);
      if (Number.isFinite(nextLat) && Number.isFinite(nextLng)) {
        movePinTo(nextLat, nextLng, 17);
      }
    } catch {
      setMapNotice('Unable to search address right now. Drag the pin or click on the map.');
    } finally {
      setSearching(false);
    }
  };

  const handleLocateMe = async () => {
    setMapNotice(null);
    setLocating(true);
    try {
      const coords = await requestCurrentCoords();
      setGeoPermState('granted');
      movePinTo(coords.latitude, coords.longitude, 18);
    } catch (err) {
      if (err instanceof GeoRequestError && err.code === 'PERMISSION_DENIED') {
        setGeoPermState('denied');
        setPermModalOpen(true);
      } else {
        setMapNotice(
          err instanceof Error
            ? err.message
            : 'Could not read GPS location. Drag the pin manually on the map.',
        );
      }
    } finally {
      setLocating(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={`Pin Location · ${branchName}`}
      subtitle="Drag the pin or click anywhere on the map to update campus coordinates"
      maxWidth="max-w-3xl"
    >
      <div className="space-y-3.5">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <form onSubmit={handleSearchPlace} className="flex-1 flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search area, street, or landmark..."
                className={`${inputClassName} pl-9`}
              />
            </div>
            <button type="submit" disabled={searching} className={secondaryButtonClassName}>
              <span>{searching ? 'Finding...' : 'Find'}</span>
            </button>
          </form>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={locating}
              onClick={handleLocateMe}
              className={secondaryButtonClassName}
            >
              <LocateFixed className={`w-4 h-4 text-[#6D28D9] ${locating ? 'animate-pulse' : ''}`} />
              <span>{locating ? 'Locating...' : 'My GPS'}</span>
            </button>

            <button
              type="button"
              onClick={() => setMapLayer((prev) => (prev === 'street' ? 'satellite' : 'street'))}
              className={secondaryButtonClassName}
            >
              <Layers className="w-4 h-4 text-[#047857]" />
              <span>{mapLayer === 'street' ? 'Satellite' : 'Street'}</span>
            </button>
          </div>
        </div>

        {mapNotice && (
          <div className="rounded-xl border border-[#FDE68A] bg-[#FEF9E7] px-3 py-2 text-xs text-[#92400E]">
            {mapNotice}
          </div>
        )}

        <div className="relative z-0 w-full h-[340px] sm:h-[400px] rounded-2xl overflow-hidden border border-[#EAE6F0] bg-[#FAF9FC]">
          <div ref={containerRef} className="w-full h-full" />
        </div>

        <div className="rounded-2xl border border-[#EAE6F0] bg-[#FAF9FC] px-4 py-3 space-y-1.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-slate-700">
              <MapPin className="w-4 h-4 text-[#6D28D9] shrink-0" />
              <span>Selected Coordinates:</span>
              <span className="font-mono font-medium text-slate-900">
                {draftLat.toFixed(6)}, {draftLng.toFixed(6)}
              </span>
            </div>
            <span className="text-[11px] text-slate-500">
              Click map or drag pin to adjust
            </span>
          </div>
          <p className="pl-6 text-[11px] text-slate-600">
            {resolvingAddress
              ? 'Resolving address for selected coordinates...'
              : resolvedAddress
                ? resolvedAddress
                : 'Address unavailable for these coordinates right now'}
          </p>
        </div>

        <div className="flex justify-end gap-2.5 pt-2 border-t border-[#EFEBF5]">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className={secondaryButtonClassName}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => onConfirmPin({ latitude: draftLat, longitude: draftLng })}
            className={primaryButtonClassName}
          >
            <MapPin className="w-4 h-4" />
            <span>{saving ? 'Updating...' : 'Apply Pin Location'}</span>
          </button>
        </div>
      </div>

      <LocationPermissionModal
        open={permModalOpen}
        permissionState={geoPermState}
        purposeText="Allow location access while using the app so we can center the campus pin on your current GPS location."
        onClose={() => setPermModalOpen(false)}
        onPermissionDenied={() => setGeoPermState('denied')}
        onGranted={(coords) => {
          setGeoPermState('granted');
          setPermModalOpen(false);
          movePinTo(coords.latitude, coords.longitude, 18);
        }}
      />
    </Modal>
  );
};
