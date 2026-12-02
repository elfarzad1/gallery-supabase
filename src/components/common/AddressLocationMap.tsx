import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, MapPin, RotateCcw } from 'lucide-react';

interface AddressLocationMapProps {
  language: 'fa' | 'en';
  province?: string;
  latitude?: number | null;
  longitude?: number | null;
  onChange: (coords: { latitude: number | null; longitude: number | null }) => void;
  heightClass?: string;
}

const PROVINCE_CENTERS: Record<string, [number, number]> = {
  تهران: [35.6892, 51.389],
  اصفهان: [32.6546, 51.668],
  'خراسان رضوی': [36.2605, 59.6168],
  فارس: [29.5918, 52.5837],
  'آذربایجان شرقی': [38.0962, 46.2738],
  مازندران: [36.5659, 53.0586],
  گیلان: [37.2808, 49.5832],
  البرز: [35.84, 50.9391],
  خوزستان: [31.3183, 48.6706],
  قم: [34.6416, 50.8746],
};

function createPinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'dvx-map-pin-wrapper',
    html: `<div style="width:28px;height:28px;border-radius:9999px;background:#2B2623;border:3px solid #F7F4EE;box-shadow:0 4px 14px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:9999px;background:#C4A47C;"></div></div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

export default function AddressLocationMap({
  language,
  province = 'تهران',
  latitude = null,
  longitude = null,
  onChange,
  heightClass = 'h-52',
}: AddressLocationMapProps) {
  const isFa = language === 'fa';
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState('');

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const fallbackCenter = PROVINCE_CENTERS[province] || PROVINCE_CENTERS['تهران'];

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const initialCenter: [number, number] =
      typeof latitude === 'number' && typeof longitude === 'number'
        ? [latitude, longitude]
        : fallbackCenter;

    const map = L.map(el, {
      center: initialCenter,
      zoom: typeof latitude === 'number' ? 15 : 12,
      attributionControl: false,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map);

    const setOrMoveMarker = (lat: number, lng: number, emit = true) => {
      const roundedLat = Math.round(lat * 1_000_000) / 1_000_000;
      const roundedLng = Math.round(lng * 1_000_000) / 1_000_000;
      if (!markerRef.current) {
        const marker = L.marker([roundedLat, roundedLng], {
          draggable: true,
          icon: createPinIcon(),
        }).addTo(map);
        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          const dLat = Math.round(pos.lat * 1_000_000) / 1_000_000;
          const dLng = Math.round(pos.lng * 1_000_000) / 1_000_000;
          onChangeRef.current({ latitude: dLat, longitude: dLng });
        });
        markerRef.current = marker;
      } else {
        markerRef.current.setLatLng([roundedLat, roundedLng]);
      }
      if (emit) {
        onChangeRef.current({ latitude: roundedLat, longitude: roundedLng });
      }
    };

    if (typeof latitude === 'number' && typeof longitude === 'number') {
      setOrMoveMarker(latitude, longitude, false);
    }

    map.on('click', (evt: L.LeafletMouseEvent) => {
      setGeoError('');
      setOrMoveMarker(evt.latlng.lat, evt.latlng.lng, true);
    });

    mapRef.current = map;

    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  // Sync external latitude/longitude updates cleanly (e.g. selecting a saved address)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (typeof latitude === 'number' && typeof longitude === 'number') {
      if (!markerRef.current) {
        const marker = L.marker([latitude, longitude], {
          draggable: true,
          icon: createPinIcon(),
        }).addTo(map);
        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          onChangeRef.current({
            latitude: Math.round(pos.lat * 1_000_000) / 1_000_000,
            longitude: Math.round(pos.lng * 1_000_000) / 1_000_000,
          });
        });
        markerRef.current = marker;
      } else {
        markerRef.current.setLatLng([latitude, longitude]);
      }
      map.setView([latitude, longitude], Math.max(map.getZoom(), 14), { animate: false });
    } else if (markerRef.current) {
      map.removeLayer(markerRef.current);
      markerRef.current = null;
    }
  }, [latitude, longitude]);

  // Center map on selected province when no pin is currently set
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (typeof latitude !== 'number' || typeof longitude !== 'number') {
      const target = PROVINCE_CENTERS[province] || PROVINCE_CENTERS['تهران'];
      map.setView(target, 12, { animate: false });
    }
  }, [province, latitude, longitude]);

  const handleUseCurrentLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError(isFa ? 'مرورگر از موقعیت‌یابی خودکار پشتیبانی نمی‌کند.' : 'Geolocation is unavailable.');
      return;
    }
    setLocating(true);
    setGeoError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const lat = Math.round(pos.coords.latitude * 1_000_000) / 1_000_000;
        const lng = Math.round(pos.coords.longitude * 1_000_000) / 1_000_000;
        onChange({ latitude: lat, longitude: lng });
        mapRef.current?.setView([lat, lng], 16, { animate: true });
      },
      () => {
        setLocating(false);
        setGeoError(isFa ? 'دسترسی به موقعیت مکانی داده نشد؛ نقطه را روی نقشه انتخاب کنید.' : 'Location permission denied; click the map instead.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div className="space-y-2 rounded-2xl border border-[#E2DBD0] bg-[#FAF8F4] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-[#2B2623]">
          <MapPin size={14} className="text-[#9C7A54]" />
          <span>{isFa ? 'انتخاب موقعیت دقیق روی نقشه (OpenStreetMap)' : 'Pinpoint Delivery Location'}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={locating}
            onClick={handleUseCurrentLocation}
            className="inline-flex items-center gap-1 rounded-lg border border-[#D6CEC1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#2B2623] hover:bg-[#EFEAE0] transition cursor-pointer disabled:opacity-50"
          >
            <Crosshair size={12} />
            <span>{locating ? (isFa ? 'در حال دریافت...' : 'Locating...') : isFa ? 'موقعیت فعلی من' : 'Use My Location'}</span>
          </button>
          {typeof latitude === 'number' && typeof longitude === 'number' && (
            <button
              type="button"
              onClick={() => onChange({ latitude: null, longitude: null })}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E2DBD0] bg-white px-2 py-1 text-[11px] font-bold text-[#6E675F] hover:text-[#9E3333] transition cursor-pointer"
              title={isFa ? 'پاک کردن نقطه' : 'Clear pin'}
            >
              <RotateCcw size={12} />
              <span>{isFa ? 'حذف پین' : 'Clear'}</span>
            </button>
          )}
        </div>
      </div>

      <div
        ref={containerRef}
        className={`w-full ${heightClass} overflow-hidden rounded-xl border border-[#D6CEC1] bg-[#EFEAE0] relative z-0`}
        aria-label={isFa ? 'نقشه انتخاب موقعیت ارسال' : 'Delivery location map'}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6E675F]">
        <span>
          {isFa
            ? 'برای تعیین یا جابه‌جایی موقعیت، روی نقشه کلیک کنید یا پین را بکشید.'
            : 'Click on the map or drag the marker to set coordinates.'}
        </span>
        {typeof latitude === 'number' && typeof longitude === 'number' && (
          <span className="font-mono font-bold text-[#2B2623] tabular-nums" dir="ltr">
            {latitude.toFixed(5)}, {longitude.toFixed(5)}
          </span>
        )}
      </div>

      {geoError && (
        <p role="alert" className="text-[11px] font-bold text-[#A66E24]">
          {geoError}
        </p>
      )}
    </div>
  );
}
