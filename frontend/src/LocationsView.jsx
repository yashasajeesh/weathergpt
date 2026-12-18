import React, { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, ChevronRight, Globe, Bookmark } from "lucide-react";
import { WeatherIcon } from "./WeatherIcon";

const WORLD_CITIES = [
  // Asia
  { name: "Tokyo", country: "Japan", region: "Asia", lat: 35.6762, lon: 139.6503 },
  { name: "Singapore", country: "Singapore", region: "Asia", lat: 1.3521, lon: 103.8198 },
  { name: "Seoul", country: "South Korea", region: "Asia", lat: 37.5665, lon: 126.978 },
  { name: "Bangkok", country: "Thailand", region: "Asia", lat: 13.7563, lon: 100.5018 },
  { name: "Mumbai", country: "India", region: "Asia", lat: 19.076, lon: 72.8777 },
  { name: "Bengaluru", country: "India", region: "Asia", lat: 12.9716, lon: 77.5946 },
  { name: "Dubai", country: "UAE", region: "Asia", lat: 25.2048, lon: 55.2708 },
  { name: "Hong Kong", country: "China", region: "Asia", lat: 22.3193, lon: 114.1694 },
  // Europe
  { name: "London", country: "United Kingdom", region: "Europe", lat: 51.5074, lon: -0.1278 },
  { name: "Paris", country: "France", region: "Europe", lat: 48.8566, lon: 2.3522 },
  { name: "Rome", country: "Italy", region: "Europe", lat: 41.9028, lon: 12.4964 },
  { name: "Amsterdam", country: "Netherlands", region: "Europe", lat: 52.3676, lon: 4.9041 },
  { name: "Barcelona", country: "Spain", region: "Europe", lat: 41.3874, lon: 2.1686 },
  { name: "Zurich", country: "Switzerland", region: "Europe", lat: 47.3769, lon: 8.5417 },
  { name: "Istanbul", country: "Turkey", region: "Europe", lat: 41.0082, lon: 28.9784 },
  // Americas
  { name: "New York", country: "United States", region: "Americas", lat: 40.7128, lon: -74.006 },
  { name: "Los Angeles", country: "United States", region: "Americas", lat: 34.0522, lon: -118.2437 },
  { name: "Toronto", country: "Canada", region: "Americas", lat: 43.6532, lon: -79.3832 },
  { name: "Rio de Janeiro", country: "Brazil", region: "Americas", lat: -22.9068, lon: -43.1729 },
  { name: "Mexico City", country: "Mexico", region: "Americas", lat: 19.4326, lon: -99.1332 },
  // Oceania & Africa
  { name: "Sydney", country: "Australia", region: "Oceania", lat: -33.8688, lon: 151.2093 },
  { name: "Auckland", country: "New Zealand", region: "Oceania", lat: -36.8509, lon: 174.7645 },
  { name: "Cairo", country: "Egypt", region: "Africa", lat: 30.0444, lon: 31.2357 },
  { name: "Cape Town", country: "South Africa", region: "Africa", lat: -33.9249, lon: 18.4241 },
];

const REGIONS = ["All", "Asia", "Europe", "Americas", "Oceania", "Africa"];
const CACHE_KEY = "weathergpt_world_cities_v1";
const CACHE_TTL_MS = 5 * 60 * 1000;

function wmoToCondition(code, isDay = 1) {
  const map = {
    0: isDay ? "Clear Sky" : "Clear Night",
    1: "Mainly Clear",
    2: "Partly Cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Rime Fog",
    51: "Light Drizzle",
    53: "Drizzle",
    55: "Dense Drizzle",
    61: "Slight Rain",
    63: "Moderate Rain",
    65: "Heavy Rain",
    71: "Slight Snow",
    73: "Moderate Snow",
    75: "Heavy Snow",
    80: "Light Showers",
    81: "Rain Showers",
    82: "Heavy Showers",
    85: "Snow Showers",
    95: "Thunderstorm",
    96: "Hailstorm",
    99: "Severe Storm",
  };
  return map[code] || "Partly Cloudy";
}

function formatClock(isoStr) {
  if (!isoStr || typeof isoStr !== "string") return "";
  const m = isoStr.match(/T(\d{2}):(\d{2})/);
  if (!m) return "";
  const h24 = parseInt(m[1], 10);
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 || 12;
  return `${h12}:${m[2]} ${period}`;
}

function formatTemp(valC, unit) {
  if (valC === null || valC === undefined || Number.isNaN(Number(valC))) return "--";
  const num = Number(valC);
  const out = unit === "F" ? Math.round((num * 9) / 5 + 32) : Math.round(num);
  return `${out}°`;
}

function readWorldCache() {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Date.now() - parsed.ts < CACHE_TTL_MS && parsed.data) {
      return parsed.data;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

export default function LocationsView({
  savedLocations = [],
  currentWeather,
  unit = "C",
  newCityInput,
  setNewCityInput,
  onAddLocation,
  onRemoveLocation,
  onSelectCity,
}) {
  const [region, setRegion] = useState("All");
  const [worldData, setWorldData] = useState(() => readWorldCache() || {});

  useEffect(() => {
    if (readWorldCache()) return;
    const controller = new AbortController();

    const lats = WORLD_CITIES.map((c) => c.lat).join(",");
    const lons = WORLD_CITIES.map((c) => c.lon).join(",");
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&current=temperature_2m,relative_humidity_2m,is_day,weather_code&timezone=auto`;

    fetch(url, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (!payload) return;
        const arr = Array.isArray(payload) ? payload : [payload];
        const map = {};
        WORLD_CITIES.forEach((city, idx) => {
          const curr = arr[idx]?.current;
          if (!curr) return;
          const isDay = curr.is_day ?? 1;
          map[city.name.toLowerCase()] = {
            temp_c: curr.temperature_2m != null ? Math.round(curr.temperature_2m) : null,
            humidity: curr.relative_humidity_2m != null ? Math.round(curr.relative_humidity_2m) : null,
            is_day: isDay,
            condition: wmoToCondition(curr.weather_code, isDay),
            time: formatClock(curr.time),
          };
        });
        setWorldData(map);
        try {
          sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data: map }));
        } catch {
          // Ignore storage errors
        }
      })
      .catch(() => {
        // Gracefully leave city cards selectable without live telemetry
      });

    return () => controller.abort();
  }, []);

  const filteredWorld = useMemo(() => {
    if (region === "All") return WORLD_CITIES;
    return WORLD_CITIES.filter((c) => c.region === region);
  }, [region]);

  // Separate custom saved cities not already in the popular world list
  const customSaved = useMemo(() => {
    const worldSet = new Set(WORLD_CITIES.map((c) => c.name.toLowerCase()));
    return savedLocations.filter((c) => !worldSet.has(c.toLowerCase()));
  }, [savedLocations]);

  return (
    <div className="space-y-6 w-full">
      {/* Header + Add City */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-[-0.02em] text-white flex items-center gap-2">
            <Globe className="w-5 h-5 text-sky-300" strokeWidth={1.8} />
            World Locations
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            Live snapshots across {WORLD_CITIES.length} popular cities — click any card for full telemetry
          </p>
        </div>

        <form onSubmit={onAddLocation} className="flex gap-2">
          <input
            type="text"
            value={newCityInput}
            onChange={(e) => setNewCityInput(e.target.value)}
            placeholder="Add any city..."
            className="w-56 bg-white/[0.06] border border-white/[0.14] rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-sky-300/60"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-sky-100 text-slate-950 text-xs font-semibold transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </form>
      </div>

      {/* Custom Saved Cities (if user added any beyond the 24 world cities) */}
      {customSaved.length > 0 && (
        <div className="space-y-3">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-300">
            <Bookmark className="w-3.5 h-3.5 text-amber-300" strokeWidth={1.8} />
            Your Saved Cities
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {customSaved.map((c) => {
              const isCurrent = currentWeather?.city?.toLowerCase() === c.toLowerCase();
              return (
                <div
                  key={c}
                  onClick={() => onSelectCity(c)}
                  className={`cursor-pointer panel rounded-2xl p-4 transition-all group flex flex-col justify-between min-h-[104px] hover:border-white/25 ${
                    isCurrent ? "!border-sky-300/50 bg-sky-400/[0.08]" : ""
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-sm text-white truncate">{c}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveLocation(c);
                      }}
                      className="p-1 text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
                      title={`Remove ${c}`}
                      aria-label={`Remove ${c}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between mt-3">
                    <span className="text-xs text-slate-300 tabular-nums">
                      {isCurrent && currentWeather
                        ? `${formatTemp(currentWeather.temperature, unit)} · ${currentWeather.condition}`
                        : "Open forecast"}
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-white group-hover:translate-x-0.5 transition-all" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Region Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-1">
        {REGIONS.map((r) => {
          const active = region === r;
          return (
            <button
              key={r}
              type="button"
              onClick={() => setRegion(r)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-medium border transition-all cursor-pointer whitespace-nowrap ${
                active
                  ? "bg-white text-slate-950 border-white font-semibold"
                  : "bg-white/[0.04] text-slate-200 border-white/[0.1] hover:bg-white/[0.1] hover:border-white/[0.2]"
              }`}
            >
              {r}
            </button>
          );
        })}
      </div>

      {/* 24 Popular World Cities Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
        {filteredWorld.map((city) => {
          const live = worldData[city.name.toLowerCase()];
          const isCurrent = currentWeather?.city?.toLowerCase() === city.name.toLowerCase();
          const isDay = live ? live.is_day === 1 : true;
          const displayTemp =
            isCurrent && currentWeather
              ? currentWeather.temperature
              : live?.temp_c ?? null;
          const displayCond =
            isCurrent && currentWeather
              ? currentWeather.condition
              : live?.condition || "Live forecast";

          return (
            <div
              key={city.name}
              onClick={() => onSelectCity(city.name)}
              className={`relative overflow-hidden cursor-pointer panel rounded-2xl p-4 transition-all group flex flex-col justify-between min-h-[124px] hover:-translate-y-0.5 hover:border-white/[0.26] ${
                isCurrent ? "!border-sky-300/55 ring-1 ring-sky-300/25" : ""
              }`}
            >
              {/* Subtle warm daytime / cool night corner sheen */}
              <div
                className="pointer-events-none absolute inset-0 opacity-75"
                style={{
                  background: live
                    ? isDay
                      ? "radial-gradient(ellipse 75% 75% at 100% 0%, rgba(251, 191, 36, 0.16), transparent 70%)"
                      : "radial-gradient(ellipse 75% 75% at 100% 0%, rgba(129, 140, 248, 0.14), transparent 70%)"
                    : "none",
                }}
              />

              <div className="relative z-10 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-semibold text-[15px] text-white truncate group-hover:text-sky-200 transition-colors">
                    {city.name}
                  </h3>
                  <p className="text-[11px] text-slate-300 truncate mt-0.5">
                    {city.country}
                    {live?.time ? ` · ${live.time}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <WeatherIcon condition={displayCond} isDay={isDay ? 1 : 0} className="w-5 h-5" />
                  <span className="text-[22px] font-light tracking-[-0.03em] text-white tabular-nums">
                    {formatTemp(displayTemp, unit)}
                  </span>
                </div>
              </div>

              <div className="relative z-10 flex items-center justify-between mt-4 pt-2.5 border-t border-white/[0.08]">
                <span className="text-xs text-slate-300 truncate">
                  {displayCond}
                  {live?.humidity != null ? ` · ${live.humidity}%` : ""}
                </span>
                <span className="flex items-center gap-1 text-[11px] text-slate-400 group-hover:text-sky-300 transition-colors shrink-0">
                  {isCurrent ? "Active" : city.region}
                  <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
