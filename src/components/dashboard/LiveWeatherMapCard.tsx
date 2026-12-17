import React, { useEffect, useMemo, useState } from 'react';
import { MapPin } from 'lucide-react';

interface WeatherState {
  temp: number;
  feelsLike: number;
  humidity: number;
  code: number;
  isDay: boolean;
  loaded: boolean;
}

interface LocationState {
  lat: number;
  lon: number;
  label: string;
  source: 'gps' | 'default';
}

const DEFAULT_LOCATION: LocationState = {
  lat: -7.9666,
  lon: 112.6326,
  label: 'MALANG, JAWA TIMUR',
  source: 'default'
};

const MAP_ZOOM = 10;

function latLonToTileFloat(lat: number, lon: number, zoom: number) {
  const n = Math.pow(2, zoom);
  const latRad = (lat * Math.PI) / 180;
  const x = ((lon + 180) / 360) * n;
  const y =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x, y };
}

type WeatherVisualKind = 'clear_day' | 'clear_night' | 'partly_cloudy' | 'cloudy' | 'rain' | 'storm';

function describeWmoCode(code: number, isDay: boolean): { label: string; kind: WeatherVisualKind } {
  if (code === 0) {
    return { label: isDay ? 'Cerah' : 'Malam Cerah', kind: isDay ? 'clear_day' : 'clear_night' };
  }
  if (code === 1 || code === 2) {
    return { label: isDay ? 'Cerah Berawan' : 'Berawan Ringan', kind: 'partly_cloudy' };
  }
  if (code === 3 || code === 45 || code === 48) {
    return { label: code === 3 ? 'Berawan' : 'Berkabut', kind: 'cloudy' };
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return { label: code >= 61 || code >= 80 ? 'Hujan' : 'Gerimis', kind: 'rain' };
  }
  if (code >= 95) {
    return { label: 'Hujan Petir', kind: 'storm' };
  }
  return { label: 'Cerah Berawan', kind: 'partly_cloudy' };
}

const DynamicWeatherIcon: React.FC<{ kind: WeatherVisualKind; size?: number }> = ({
  kind,
  size = 34
}) => {
  if (kind === 'clear_day') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <circle cx="16" cy="16" r="6.5" fill="#F2C86B" />
        <g stroke="#F2C86B" strokeWidth="2" strokeLinecap="round">
          <line x1="16" y1="3.5" x2="16" y2="6.5" />
          <line x1="16" y1="25.5" x2="16" y2="28.5" />
          <line x1="3.5" y1="16" x2="6.5" y2="16" />
          <line x1="25.5" y1="16" x2="28.5" y2="16" />
          <line x1="7.2" y1="7.2" x2="9.3" y2="9.3" />
          <line x1="22.7" y1="22.7" x2="24.8" y2="24.8" />
          <line x1="24.8" y1="7.2" x2="22.7" y2="9.3" />
          <line x1="9.3" y1="22.7" x2="7.2" y2="24.8" />
        </g>
      </svg>
    );
  }

  if (kind === 'clear_night') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path
          d="M21.5 18.8A7.5 7.5 0 0 1 13.2 7.5a7.5 7.5 0 1 0 11.3 11.3Z"
          fill="#EBCF98"
        />
      </svg>
    );
  }

  if (kind === 'cloudy') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path
          d="M11 23.5H23.2C25.6 23.5 27.5 21.7 27.5 19.3C27.5 17.2 25.9 15.4 23.8 15.2C23.1 11.9 20.3 9.5 16.9 9.5C13.1 9.5 10.1 12.4 9.9 16.2C7.6 16.7 6 18.6 6 20.8C6 22.4 8 23.5 11 23.5Z"
          fill="#DCE4F2"
        />
      </svg>
    );
  }

  if (kind === 'rain') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path
          d="M10 20H22.2C24.4 20 26.2 18.3 26.2 16.2C26.2 14.3 24.8 12.7 22.9 12.5C22.3 9.7 19.8 7.6 16.8 7.6C13.5 7.6 10.8 10.2 10.6 13.5C8.7 13.9 7.3 15.5 7.3 17.4C7.3 18.9 8.5 20 10 20Z"
          fill="#DCE4F2"
        />
        <g stroke="#7DD3FC" strokeWidth="2" strokeLinecap="round">
          <line x1="11.5" y1="23" x2="10.2" y2="26.5" />
          <line x1="16.5" y1="23" x2="15.2" y2="26.5" />
          <line x1="21.5" y1="23" x2="20.2" y2="26.5" />
        </g>
      </svg>
    );
  }

  if (kind === 'storm') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path
          d="M10 19.5H22.2C24.4 19.5 26.2 17.8 26.2 15.7C26.2 13.8 24.8 12.2 22.9 12C22.3 9.2 19.8 7.2 16.8 7.2C13.5 7.2 10.8 9.8 10.6 13.1C8.7 13.5 7.3 15.1 7.3 17C7.3 18.4 8.5 19.5 10 19.5Z"
          fill="#CBD5E1"
        />
        <path d="M17.2 19.5L13.5 24.5H16.6L15.4 29L20.5 23.2H17.3L18.6 19.5H17.2Z" fill="#F2C86B" />
      </svg>
    );
  }

  // Default: partly_cloudy (sun behind cloud)
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <circle cx="19.5" cy="11.5" r="5" fill="#F2C86B" />
      <g stroke="#F2C86B" strokeWidth="1.6" strokeLinecap="round">
        <line x1="19.5" y1="3.5" x2="19.5" y2="5.2" />
        <line x1="25.5" y1="6.2" x2="24.2" y2="7.5" />
        <line x1="27.2" y1="11.5" x2="25.6" y2="11.5" />
      </g>
      <path
        d="M9.5 23.5H21.2C23.5 23.5 25.3 21.8 25.3 19.6C25.3 17.6 23.8 16 21.8 15.8C21.2 12.9 18.6 10.8 15.5 10.8C12 10.8 9.2 13.5 9.1 16.9C7.1 17.3 5.7 19 5.7 21C5.7 22.5 7.3 23.5 9.5 23.5Z"
        fill="#E8EDF7"
      />
    </svg>
  );
};

export const LiveWeatherMapCard: React.FC = () => {
  const [location, setLocation] = useState<LocationState>(DEFAULT_LOCATION);
  const [weather, setWeather] = useState<WeatherState>({
    temp: 28,
    feelsLike: 30,
    humidity: 68,
    code: 2,
    isDay: true,
    loaded: false
  });
  const [failedTiles, setFailedTiles] = useState<Record<string, boolean>>({});
  const [locating, setLocating] = useState(false);

  const formattedDate = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      }).format(new Date());
    } catch {
      return new Date().toLocaleDateString('id-ID');
    }
  }, []);

  const requestDeviceLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      pos => {
        setLocating(false);
        setLocation(prev => ({
          ...prev,
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          label: 'LOKASI SAAT INI',
          source: 'gps'
        }));
      },
      () => {
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 10 * 60 * 1000 }
    );
  };

  // Detect current device coordinates independently per browser session
  useEffect(() => {
    requestDeviceLocation();
  }, []);

  // Fetch free Open-Meteo weather + free reverse geocode whenever location updates
  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    const loadWeatherAndCity = async () => {
      try {
        const wUrl = `https://api.open-meteo.com/v1/forecast?latitude=${location.lat.toFixed(
          4
        )}&longitude=${location.lon.toFixed(
          4
        )}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,is_day&timezone=auto`;
        const res = await fetch(wUrl, { signal: controller.signal });
        if (res.ok) {
          const data = await res.json();
          const cur = data?.current;
          if (active && cur) {
            setWeather({
              temp: Math.round(Number(cur.temperature_2m ?? 28)),
              feelsLike: Math.round(Number(cur.apparent_temperature ?? cur.temperature_2m ?? 30)),
              humidity: Math.round(Number(cur.relative_humidity_2m ?? 68)),
              code: Number(cur.weather_code ?? 2),
              isDay: cur.is_day !== 0,
              loaded: true
            });
          }
        }
      } catch {
        // Keep graceful defaults when offline
      }

      if (location.source === 'gps') {
        try {
          const geoUrl = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${location.lat.toFixed(
            4
          )}&longitude=${location.lon.toFixed(4)}&localityLanguage=id`;
          const gRes = await fetch(geoUrl, { signal: controller.signal });
          if (gRes.ok) {
            const gData = await gRes.json();
            const city = gData?.city || gData?.locality || '';
            const region = gData?.principalSubdivision || '';
            const formatted = [city, region].filter(Boolean).join(', ').toUpperCase();
            if (active && formatted) {
              setLocation(prev => ({ ...prev, label: formatted }));
            }
          }
        } catch {
          // Keep existing label if reverse geocode fails
        }
      }
    };

    void loadWeatherAndCity();
    return () => {
      active = false;
      controller.abort();
    };
  }, [location.lat, location.lon, location.source]);

  // Compute 3x3 zoomed-out OpenStreetMap tile grid (shown in dark mode via CSS filter) centered accurately on (lat, lon)
  const tileGrid = useMemo(() => {
    const { x, y } = latLonToTileFloat(location.lat, location.lon, MAP_ZOOM);
    const centerTileX = Math.floor(x);
    const centerTileY = Math.floor(y);
    const fracX = x - centerTileX;
    const fracY = y - centerTileY;
    const tiles: Array<{ key: string; url: string; dx: number; dy: number }> = [];
    const maxIndex = Math.pow(2, MAP_ZOOM);

    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tx = ((centerTileX + dx) % maxIndex + maxIndex) % maxIndex;
        const ty = Math.max(0, Math.min(maxIndex - 1, centerTileY + dy));
        tiles.push({
          key: `${MAP_ZOOM}-${tx}-${ty}`,
          url: `https://tile.openstreetmap.org/${MAP_ZOOM}/${tx}/${ty}.png`,
          dx,
          dy
        });
      }
    }

    return { tiles, fracX, fracY };
  }, [location.lat, location.lon]);

  const weatherMeta = describeWmoCode(weather.code, weather.isDay);

  return (
    <section className="bestari-glass relative overflow-hidden rounded-[20px] min-h-[210px] sm:min-h-[250px] lg:min-h-0 flex flex-col justify-between border border-[#D9B878]/28 bg-[#0F1522]">
      {/* Stylized dark vector fallback canvas beneath live tiles */}
      <svg
        viewBox="0 0 460 320"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        className="absolute inset-0 w-full h-full z-0"
      >
        <rect width="460" height="320" fill="#0F1522" />
        <path
          d="M-20 215 Q 95 170 205 205 T 480 185 L 480 232 Q 210 245 100 210 T -20 245 Z"
          fill="#132238"
        />
        <rect x="20" y="34" width="90" height="58" rx="10" fill="#122126" />
        <rect x="330" y="42" width="106" height="66" rx="12" fill="#122024" />
        <rect x="44" y="138" width="110" height="52" rx="10" fill="#14232A" />
        <rect x="292" y="182" width="124" height="62" rx="10" fill="#132128" />
        <path d="M-10 132 Q 150 112 260 156 T 470 144" stroke="#28354E" strokeWidth="6" fill="none" />
        <path d="M-10 132 Q 150 112 260 156 T 470 144" stroke="#3F5276" strokeWidth="1.5" fill="none" />
        <path d="M214 -10 Q 228 118 258 330" stroke="#28354E" strokeWidth="6" fill="none" />
        <path d="M214 -10 Q 228 118 258 330" stroke="#3F5276" strokeWidth="1.5" fill="none" />
        <path d="M52 330 L 382 -10" stroke="#222D44" strokeWidth="3.5" fill="none" />
      </svg>

      {/* Live Zoomed-Out OpenStreetMap Tiles (dark mode filter) Centered on Admin Location */}
      <div
        aria-hidden="true"
        className="absolute inset-0 z-[1] overflow-hidden pointer-events-none opacity-90"
      >
        <div
          className="absolute left-1/2 top-1/2"
          style={{
            width: 768,
            height: 768,
            transform: `translate(${-(256 + tileGrid.fracX * 256)}px, ${-(
              256 + tileGrid.fracY * 256
            )}px)`
          }}
        >
          {tileGrid.tiles.map(t =>
            failedTiles[t.key] ? null : (
              <img
                key={t.key}
                src={t.url}
                alt=""
                loading="lazy"
                onError={() =>
                  setFailedTiles(prev => (prev[t.key] ? prev : { ...prev, [t.key]: true }))
                }
                className="absolute w-[256px] h-[256px] select-none object-cover [filter:invert(1)_hue-rotate(200deg)_grayscale(0.55)_brightness(0.78)_contrast(0.92)]"
                style={{
                  left: (t.dx + 1) * 256,
                  top: (t.dy + 1) * 256
                }}
              />
            )
          )}
        </div>
      </div>

      {/* Subtle top and bottom dark readability gradient veil */}
      <div
        aria-hidden="true"
        className="absolute inset-0 z-[2] pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(10,13,20,0.74) 0%, rgba(10,13,20,0.12) 40%, rgba(10,13,20,0.22) 64%, rgba(10,13,20,0.88) 100%)'
        }}
      />

      {/* Center Pulsing Champagne Pin */}
      <div
        aria-hidden="true"
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-[3] pointer-events-none flex items-center justify-center"
      >
        <span className="w-16 h-16 rounded-full bg-[#D9B878]/14 border border-[#D9B878]/35 animate-pulse" />
        <span className="absolute w-8 h-8 rounded-full bg-[#D9B878]/26" />
        <span className="absolute w-3.5 h-3.5 rounded-full bg-[#EBCF98] border-2 border-[#0B0D12] shadow-[0_0_16px_rgba(235,207,152,0.85)]" />
      </div>

      {/* Floating Top Bar: Location Pill & Admin GPS Indicator */}
      <div className="relative z-[4] px-4 pt-3.5 sm:px-4.5 sm:pt-4 flex items-center justify-between gap-2">
        <button
          type="button"
          data-no-scale
          onClick={requestDeviceLocation}
          title="Perbarui lokasi perangkat admin"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0C0F18]/80 backdrop-blur-md border border-[#D9B878]/35 text-[10px] sm:text-[11px] font-bold tracking-[0.06em] uppercase text-[#E2C185] max-w-[66%] cursor-pointer hover:border-[#D9B878]/65 transition-colors"
        >
          <MapPin className="w-3 h-3 shrink-0 text-[#E2C185]" aria-hidden="true" />
          <span className="truncate">{location.label}</span>
        </button>

        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0C0F18]/80 backdrop-blur-md border border-white/[0.12] text-[10px] sm:text-[10.5px] font-medium text-[#C8CDD8] shrink-0">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              location.source === 'gps' ? 'bg-[#42C98A]' : 'bg-[#D9B878]'
            }`}
          />
          <span>{locating ? 'Mencari GPS...' : location.source === 'gps' ? 'Lokasi Admin' : 'Area Studio'}</span>
        </span>
      </div>

      {/* Floating Bottom Info: Dynamic Weather Icon, Temperature, Date & Humidity */}
      <div className="relative z-[4] px-4 pb-3.5 sm:px-4.5 sm:pb-4 pt-12 flex items-end justify-between gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#0C0F18]/80 backdrop-blur-md border border-white/[0.12] flex items-center justify-center shrink-0">
            <DynamicWeatherIcon kind={weatherMeta.kind} size={30} />
          </div>
          <div className="min-w-0">
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="font-figure-inter text-[26px] sm:text-[32px] font-bold leading-none tracking-[-0.03em] text-[#F6F1E6]">
                {weather.temp}°C
              </span>
              <span className="text-[12px] sm:text-[13.5px] font-semibold text-[#E2C185] truncate">
                {weatherMeta.label}
              </span>
            </div>
            <div className="mt-1 text-[11px] sm:text-[12px] font-medium text-[#E8E6DF] truncate">
              {formattedDate}
            </div>
          </div>
        </div>

        <div className="text-right text-[10.5px] sm:text-[11px] text-[#C4C9D6] leading-[1.45] shrink-0 font-figure-inter">
          <div>Lembap {weather.humidity}%</div>
          <div className="hidden sm:block">Terasa {weather.feelsLike}°C</div>
        </div>
      </div>

      <a
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer"
        className="absolute right-2 top-1/2 -translate-y-1/2 z-[4] text-[8.5px] text-white/35 hover:text-white/70 [writing-mode:vertical-rl] rotate-180"
      >
        © OpenStreetMap
      </a>
    </section>
  );
};
