import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { 
  Cloud, 
  Compass, 
  Bell, 
  BarChart2, 
  MapPin, 
  Settings, 
  Search, 
  Droplets, 
  Wind, 
  Gauge, 
  Eye, 
  Sun, 
  Moon, 
  Maximize2, 
  Play, 
  Pause,
  ChevronRight, 
  ChevronDown,
  Sparkles,
  ShieldAlert,
  CheckCircle2
} from 'lucide-react';
import { API_BASE_URL } from './config';
import WeatherMap from './WeatherMap';
import HistoryChart from './HistoryChart';
import WeatherChart from './WeatherChart';
import RainMap from './RainMap';
import { getSunPosition, getMoonPhase, getAqiAdvisory, getUvAdvisory } from './sunMoonUtils';

function formatHourLabel(isoString, index) {
  if (index === 0) return 'Now';
  if (!isoString) return `${index}h`;
  try {
    const d = new Date(isoString);
    let h = d.getHours();
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${h} ${ampm}`;
  } catch {
    return `${index}h`;
  }
}

function formatDayLabel(isoString, index) {
  if (index === 0) return { day: 'Tue', sub: 'Today' };
  if (!isoString) return { day: `Day ${index + 1}` };
  try {
    const d = new Date(isoString);
    const day = d.toLocaleDateString('en-US', { weekday: 'short' });
    return { day };
  } catch {
    return { day: `Day ${index + 1}` };
  }
}

function formatTime(isoString) {
  if (!isoString) return '--:--';
  try {
    const d = new Date(isoString);
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  } catch {
    return isoString;
  }
}

function calculateDaylight(sunriseIso, sunsetIso) {
  if (!sunriseIso || !sunsetIso) return '11h 33m';
  try {
    const rise = new Date(sunriseIso);
    const set = new Date(sunsetIso);
    const diffMs = set.getTime() - rise.getTime();
    if (diffMs > 0) {
      const hours = Math.floor(diffMs / (1000 * 60 * 60));
      const mins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
      return `${hours}h ${mins}m`;
    }
  } catch {}
  return '11h 33m';
}

function getWeatherIconEmoji(code, isDay = 1) {
  if (code === 0) return isDay ? "☀️" : "🌙";
  if (code === 1) return isDay ? "🌤️" : "🌙";
  if (code === 2) return "⛅";
  if (code === 3) return "☁️";
  if ([45, 48].includes(code)) return "🌫️";
  if ([51, 53, 55, 56, 57].includes(code)) return "🌦️";
  if ([61, 63, 65, 80, 81, 82].includes(code)) return "🌧️";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "❄️";
  if ([95, 96, 99].includes(code)) return "⛈️";
  return "⛅";
}

function getWeatherDesc(code) {
  if (code === 0) return "Clear Sky";
  if (code === 1 || code === 2) return "Partly Cloudy";
  if (code === 3) return "Overcast";
  if ([45, 48].includes(code)) return "Foggy";
  if ([51, 53, 55, 56, 57].includes(code)) return "Drizzle";
  if ([61, 63, 65, 80, 81, 82].includes(code)) return "Rainy";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "Snow";
  if ([95, 96, 99].includes(code)) return "Thunderstorm";
  return "Partly Cloudy";
}

function getAqiBadge(aqi) {
  const val = Number(aqi) || 0;
  if (val <= 50) return { label: "Good", desc: "Safe and healthy to be outdoors.", text: "text-emerald-400", bg: "bg-emerald-500/20", border: "border-emerald-500/30" };
  if (val <= 100) return { label: "Moderate", desc: "Acceptable quality; sensitive individuals should take care.", text: "text-yellow-400", bg: "bg-yellow-500/20", border: "border-yellow-500/30" };
  if (val <= 150) return { label: "Sensitive", desc: "Members of sensitive groups may experience health effects.", text: "text-orange-400", bg: "bg-orange-500/20", border: "border-orange-500/30" };
  if (val <= 200) return { label: "Unhealthy", desc: "Everyone may begin to experience health effects.", text: "text-rose-400", bg: "bg-rose-500/20", border: "border-rose-500/30" };
  return { label: "Hazardous", desc: "Emergency health warning of severe conditions.", text: "text-purple-400", bg: "bg-purple-500/20", border: "border-purple-500/30" };
}

function getUvBadge(uv) {
  const val = Number(uv) || 0;
  if (val < 3) return { label: "Low", desc: "Minimal sun protection required for normal exposure.", text: "text-emerald-400", bg: "bg-emerald-500/20", border: "border-emerald-500/30" };
  if (val < 6) return { label: "Moderate", desc: "Moderate UV. Use sun protection (SPF 30+).", text: "text-amber-400", bg: "bg-amber-500/20", border: "border-amber-500/30" };
  if (val < 8) return { label: "High", desc: "Protection against sun damage is needed. Seek shade midday.", text: "text-orange-400", bg: "bg-orange-500/20", border: "border-orange-500/30" };
  if (val < 11) return { label: "Very High", desc: "Extra protection needed. Avoid midday sun & wear SPF 30+.", text: "text-rose-400", bg: "bg-rose-500/20", border: "border-rose-500/30" };
  return { label: "Extreme", desc: "Take all precautions. Unprotected skin can burn in minutes.", text: "text-purple-400", bg: "bg-purple-500/20", border: "border-purple-500/30" };
}

const POPULAR_CITIES = [
  { name: "Bengaluru", country: "India", lat: 12.9716, lon: 77.5946 },
  { name: "Mumbai", country: "India", lat: 19.0760, lon: 72.8777 },
  { name: "New Delhi", country: "India", lat: 28.6139, lon: 77.2090 },
  { name: "London", country: "United Kingdom", lat: 51.5074, lon: -0.1278 },
  { name: "New York", country: "United States", lat: 40.7128, lon: -74.0060 },
  { name: "Tokyo", country: "Japan", lat: 35.6762, lon: 139.6503 },
  { name: "Dubai", country: "United Arab Emirates", lat: 25.2048, lon: 55.2708 },
  { name: "Sydney", country: "Australia", lat: -33.8688, lon: 151.2093 }
];

export default function WeatherDashboard({ onSwitchToChat }) {
  const [activeTab, setActiveTab] = useState("Weather");
  const [unit, setUnit] = useState("C");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchError, setSearchError] = useState("");
  const [loading, setLoading] = useState(false);
  const [weatherData, setWeatherData] = useState(null);
  const [currentCity, setCurrentCity] = useState("Bengaluru, India");
  const [coords, setCoords] = useState({ lat: 12.9716, lon: 77.5946 });

  // Radar Timeline Scrubber State
  const [radarPlaying, setRadarPlaying] = useState(false);
  const [radarStage, setRadarStage] = useState("Now");
  const radarStages = ["Now", "30m", "1h", "2h"];

  const searchInputRef = useRef(null);

  // Keyboard shortcut listener: Cmd+K or Ctrl+K
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Radar timeline animation
  useEffect(() => {
    let timer;
    if (radarPlaying) {
      timer = setInterval(() => {
        setRadarStage((prev) => {
          const idx = radarStages.indexOf(prev);
          return radarStages[(idx + 1) % radarStages.length];
        });
      }, 1200);
    }
    return () => clearInterval(timer);
  }, [radarPlaying]);

  // Fetch complete weather (Forecast + UV + AQI)
  const fetchWeather = async (cityParam = null, latParam = null, lonParam = null) => {
    setLoading(true);
    setSearchError("");
    try {
      let url = `${API_BASE_URL}/api/weather-complete`;
      if (cityParam) {
        url += `?city=${encodeURIComponent(cityParam)}`;
      } else if (latParam !== null && lonParam !== null) {
        url += `?lat=${latParam}&lon=${lonParam}`;
      } else {
        url += `?lat=12.9716&lon=77.5946`;
      }

      const res = await axios.get(url);
      if (res.data && !res.data.error) {
        setWeatherData(res.data);
        if (res.data.location) {
          setCurrentCity(res.data.location);
        }
        if (res.data.lat !== undefined && res.data.lon !== undefined) {
          setCoords({ lat: res.data.lat, lon: res.data.lon });
        }
      }
    } catch (err) {
      console.warn("Could not fetch live weather from backend; using default state.", err);
      if (cityParam) {
        setSearchError(`City "${cityParam}" not found. Please check spelling.`);
        setTimeout(() => setSearchError(""), 4000);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWeather();
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      fetchWeather(searchQuery.trim());
      setSearchQuery("");
    }
  };

  // Convert temp based on unit
  const formatTemp = (celsius) => {
    if (celsius === undefined || celsius === null) return "--";
    const num = Number(celsius);
    if (unit === "F") {
      return Math.round((num * 9) / 5 + 32);
    }
    return Math.round(num);
  };

  const speedUnit = unit === "F" ? "mph" : "km/h";
  const formatSpeed = (kph) => {
    if (kph === undefined || kph === null) return "--";
    const num = Number(kph);
    if (unit === "F") {
      return Math.round(num * 0.621371);
    }
    return Math.round(num);
  };

  // Extract metrics from live data or use defaults
  const current = weatherData?.current || {};
  const daily = weatherData?.daily || {};
  const hourly = weatherData?.hourly || {};
  const aqiObj = weatherData?.aqi || {};

  const tempVal = weatherData?.temperature !== undefined
    ? weatherData.temperature
    : (current.temperature_2m !== undefined ? current.temperature_2m : 24);

  const feelsLike = weatherData?.apparent_temperature !== undefined
    ? weatherData.apparent_temperature
    : (current.apparent_temperature !== undefined ? current.apparent_temperature : 26);

  const humidity = weatherData?.humidity !== undefined
    ? (typeof weatherData.humidity === "string" ? parseInt(weatherData.humidity, 10) || 78 : weatherData.humidity)
    : (current.relative_humidity_2m !== undefined ? current.relative_humidity_2m : 78);

  const windSpeed = weatherData?.wind !== undefined
    ? (typeof weatherData.wind === "string" ? parseInt(weatherData.wind, 10) || 11 : weatherData.wind)
    : (current.wind_speed_10m !== undefined ? current.wind_speed_10m : 11);

  const windDir = current.wind_direction_10m !== undefined ? `${current.wind_direction_10m}°` : "NE";

  const pressure = weatherData?.pressure !== undefined
    ? (typeof weatherData.pressure === "string" ? parseInt(weatherData.pressure, 10) || 1012 : Math.round(weatherData.pressure))
    : (current.surface_pressure !== undefined ? Math.round(current.surface_pressure) : 1012);

  const uvVal = typeof weatherData?.uv_index === "number"
    ? weatherData.uv_index
    : (current.uv_index !== undefined ? current.uv_index : 3);

  const aqiVal = typeof weatherData?.aqi === "number"
    ? weatherData.aqi
    : (aqiObj.us_aqi !== undefined ? aqiObj.us_aqi : 42);

  const weatherCode = current.weather_code !== undefined ? current.weather_code : 2;
  const isDay = current.is_day !== undefined ? current.is_day : 1;
  const weatherStatus = weatherData?.condition || getWeatherDesc(weatherCode);

  const aqiBadge = getAqiBadge(aqiVal);
  const uvBadge = getUvBadge(uvVal);

  const aqiPinPercent = Math.min(Math.max((aqiVal / 300) * 100, 5), 95);
  const uvPinPercent = Math.min(Math.max((uvVal / 12) * 100, 5), 95);

  const sunriseIso = daily?.sunrise?.[0];
  const sunsetIso = daily?.sunset?.[0];
  const sunriseStr = weatherData?.sunrise || (sunriseIso ? formatTime(sunriseIso) : "6:21 AM");
  const sunsetStr = weatherData?.sunset || (sunsetIso ? formatTime(sunsetIso) : "5:54 PM");
  const daylightStr = calculateDaylight(sunriseIso, sunsetIso);

  // Hourly data (live formatted items or raw times or fallback)
  const hourlyData = Array.isArray(weatherData?.hourly) && weatherData.hourly.length > 0
    ? weatherData.hourly.map((h) => ({
        time: h.time,
        temp: `${formatTemp(typeof h.temp === "string" ? parseInt(h.temp, 10) || 24 : h.temp)}°`,
        icon: h.icon || "⛅",
        rain: h.rain
      }))
    : (hourly?.time && hourly.time.length > 0
        ? hourly.time.slice(0, 12).map((timeStr, idx) => ({
            time: formatHourLabel(timeStr, idx),
            temp: `${formatTemp(hourly.temperature_2m?.[idx] ?? 24)}°`,
            icon: getWeatherIconEmoji(hourly.weather_code?.[idx] ?? 2, 1),
            rain: hourly.precipitation_probability?.[idx] > 0 ? `${hourly.precipitation_probability[idx]}%` : null
          }))
        : [
            { time: "Now", temp: `${formatTemp(24)}°`, icon: "⛅" },
            { time: "8 AM", temp: `${formatTemp(25)}°`, icon: "☀️" },
            { time: "9 AM", temp: `${formatTemp(26)}°`, icon: "🌤️" },
            { time: "10 AM", temp: `${formatTemp(27)}°`, icon: "🌤️" },
            { time: "11 AM", temp: `${formatTemp(28)}°`, icon: "⛅" },
            { time: "12 PM", temp: `${formatTemp(29)}°`, icon: "⛅" },
            { time: "1 PM", temp: `${formatTemp(29)}°`, icon: "⛅" },
            { time: "2 PM", temp: `${formatTemp(28)}°`, icon: "🌧️", rain: "40%" },
            { time: "3 PM", temp: `${formatTemp(27)}°`, icon: "🌧️", rain: "60%" },
            { time: "4 PM", temp: `${formatTemp(26)}°`, icon: "🌧️", rain: "60%" },
            { time: "5 PM", temp: `${formatTemp(25)}°`, icon: "🌧️", rain: "60%" },
            { time: "6 PM", temp: `${formatTemp(24)}°`, icon: "🌙" },
          ]);

  // 7-day data (live formatted forecast or raw times or fallback)
  const weeklyData = Array.isArray(weatherData?.forecast) && weatherData.forecast.length > 0
    ? weatherData.forecast.map((f) => {
        const temps = typeof f.temp === "string" ? f.temp.replace(/°/g, "").split(" ") : [];
        const maxT = formatTemp(temps[0] ? parseInt(temps[0], 10) : 29);
        const minT = formatTemp(temps[1] ? parseInt(temps[1], 10) : 22);
        return {
          day: f.day,
          sub: f.sub,
          temp: `${maxT}° ${minT}°`,
          rain: f.rain,
          icon: f.icon || "⛅",
          active: !!f.active
        };
      })
    : (daily?.time && daily.time.length > 0
        ? daily.time.slice(0, 7).map((timeStr, idx) => {
            const labels = formatDayLabel(timeStr, idx);
            const maxT = formatTemp(daily.temperature_2m_max?.[idx] ?? 29);
            const minT = formatTemp(daily.temperature_2m_min?.[idx] ?? 22);
            const pop = daily.precipitation_probability_max?.[idx] ?? 0;
            return {
              day: labels.day,
              sub: labels.sub,
              temp: `${maxT}° ${minT}°`,
              rain: pop > 0 ? `${pop}%` : null,
              icon: getWeatherIconEmoji(daily.weather_code?.[idx] ?? 2, 1),
              active: idx === 0
            };
          })
        : [
            { day: "Tue", sub: "Today", temp: `${formatTemp(29)}° ${formatTemp(22)}°`, rain: "60%", icon: "🌧️", active: true },
            { day: "Wed", temp: `${formatTemp(28)}° ${formatTemp(21)}°`, rain: "40%", icon: "🌧️" },
            { day: "Thu", temp: `${formatTemp(27)}° ${formatTemp(21)}°`, icon: "🌤️" },
            { day: "Fri", temp: `${formatTemp(28)}° ${formatTemp(20)}°`, icon: "☀️" },
            { day: "Sat", temp: `${formatTemp(29)}° ${formatTemp(21)}°`, icon: "⛅" },
            { day: "Sun", temp: `${formatTemp(27)}° ${formatTemp(21)}°`, rain: "50%", icon: "🌧️" },
            { day: "Mon", temp: `${formatTemp(28)}° ${formatTemp(21)}°`, icon: "☀️" },
          ]);

  return (
    <div className="flex h-screen w-full bg-[#090d16] text-slate-100 overflow-hidden font-sans select-none">
      {/* ─── LEFT SIDEBAR ─────────────────────────────────────────── */}
      <aside className="w-56 flex flex-col justify-between p-4 border-r border-white/5 bg-[#0d1424]/80 backdrop-blur-xl shrink-0 z-20">
        <div className="space-y-6">
          {/* macOS window control dots */}
          <div className="flex items-center space-x-2 px-2 pt-1">
            <span className="w-3 h-3 rounded-full bg-red-500 inline-block"></span>
            <span className="w-3 h-3 rounded-full bg-yellow-500 inline-block"></span>
            <span className="w-3 h-3 rounded-full bg-green-500 inline-block"></span>
          </div>

          {/* Logo */}
          <div className="flex items-center space-x-2.5 px-2">
            <Cloud className="w-6 h-6 text-sky-400" />
            <span className="font-semibold text-lg tracking-tight">WeatherGPT</span>
          </div>

          {/* Nav Items */}
          <nav className="space-y-1">
            {[
              { name: "Weather", icon: Cloud },
              { name: "Maps", icon: Compass },
              { name: "Alerts", icon: Bell, badge: 2 },
              { name: "Insights", icon: BarChart2 },
              { name: "Locations", icon: MapPin },
              { name: "Settings", icon: Settings },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.name;
              return (
                <button
                  key={item.name}
                  onClick={() => setActiveTab(item.name)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    isActive
                      ? "bg-white/10 text-white shadow-sm"
                      : "text-slate-400 hover:text-slate-200 hover:bg-white/5"
                  }`}
                >
                  <div className="flex items-center space-x-3">
                    <Icon className="w-4 h-4" />
                    <span>{item.name}</span>
                  </div>
                  {item.badge && (
                    <span className="bg-amber-500 text-black text-xs font-bold px-1.5 py-0.2 rounded-full">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* AI Assistant shortcut */}
        {onSwitchToChat && (
          <div className="pt-4 border-t border-white/5">
            <button
              onClick={onSwitchToChat}
              className="w-full flex items-center justify-center gap-2 bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 border border-sky-500/20 rounded-xl py-2.5 px-3 text-xs font-semibold transition-all"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ask Weather AI</span>
            </button>
          </div>
        )}
      </aside>

      {/* ─── MAIN CONTENT AREA ────────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Search Bar Header */}
        <header className="h-16 flex items-center justify-between px-8 border-b border-white/5 bg-[#0d1424]/40 backdrop-blur-md shrink-0 z-10">
          <form onSubmit={handleSearchSubmit} className="relative w-96">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (searchError) setSearchError("");
              }}
              placeholder="Search for a city, place, or airport..."
              className="w-full bg-white/5 border border-white/10 rounded-xl pl-9 pr-12 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 bg-white/10 px-1.5 py-0.5 rounded font-mono">
              ⌘ K
            </span>
            {searchError && (
              <span className="absolute -bottom-5 left-3 text-[10px] text-amber-400">
                {searchError}
              </span>
            )}
          </form>

          <div className="flex items-center space-x-4">
            {onSwitchToChat && (
              <div className="flex bg-white/5 border border-white/10 rounded-full p-0.5 text-xs font-medium">
                <button
                  className="px-2.5 py-1 rounded-full bg-sky-500 text-white shadow-sm"
                >
                  Dashboard
                </button>
                <button
                  onClick={onSwitchToChat}
                  className="px-2.5 py-1 rounded-full text-slate-400 hover:text-slate-200 transition"
                >
                  Ask AI
                </button>
              </div>
            )}

            {/* Unit Toggle */}
            <div className="flex bg-white/5 border border-white/10 rounded-full p-0.5 text-xs font-medium">
              <button
                onClick={() => setUnit("C")}
                className={`px-2.5 py-1 rounded-full transition ${
                  unit === "C" ? "bg-white/20 text-white" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                °C
              </button>
              <button
                onClick={() => setUnit("F")}
                className={`px-2.5 py-1 rounded-full transition ${
                  unit === "F" ? "bg-white/20 text-white" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                °F
              </button>
            </div>

            <div className="w-8 h-8 rounded-full bg-slate-700 border border-white/10 flex items-center justify-center text-xs text-slate-300">
              👤
            </div>
          </div>
        </header>

        {/* Dashboard Content */}
        <main className="flex-1 overflow-y-auto p-6">
          {/* TAB 1: WEATHER (3-COLUMN DESKTOP COCKPIT) */}
          {activeTab === "Weather" && (
            <div className="grid grid-cols-12 gap-6 max-w-7xl mx-auto">
              {/* Left 8 Columns: Hero + Forecasts */}
              <section className="col-span-12 lg:col-span-8 flex flex-col space-y-6">
                {/* Hero Current Weather */}
                <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#17223b]/90 via-[#1e2a47]/70 to-[#0e1626]/40 border border-white/10 p-6 shadow-xl">
                  {/* Cinematic Mountain/Sunset Atmospheric Backdrop */}
                  <div className="absolute inset-0 -z-10 pointer-events-none opacity-45 overflow-hidden">
                    <img 
                      src="https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1200&q=80" 
                      alt="Scenic Atmospheric Backdrop" 
                      className="w-full h-full object-cover object-center filter brightness-90 contrast-110"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-[#0d1424] via-[#0d1424]/80 to-transparent" />
                  </div>

                  <div className="relative z-10">
                    <button 
                      onClick={() => setActiveTab("Locations")}
                      className="flex items-center space-x-2 text-sm text-slate-300 font-medium hover:text-white transition"
                    >
                      <MapPin className="w-4 h-4 text-sky-400" />
                      <span>{currentCity}</span>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                      {loading && <span className="text-xs text-sky-400 animate-pulse ml-2">loading...</span>}
                    </button>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} • Live Telemetry
                    </p>

                    <div className="flex items-center space-x-6 my-4">
                      <div className="text-6xl font-light tracking-tighter">
                        {formatTemp(tempVal)}°{unit}
                      </div>
                      <div>
                        <div className="text-3xl mb-1">{getWeatherIconEmoji(weatherCode, isDay)}</div>
                        <h3 className="text-lg font-medium text-white">{weatherStatus}</h3>
                        <p className="text-xs text-slate-400">Feels like {formatTemp(feelsLike)}°{unit}</p>
                      </div>
                    </div>

                    {/* Weather Metrics Strip (5 Attributes) */}
                    <div className="grid grid-cols-5 gap-3 pt-4 border-t border-white/10 text-xs">
                      <div className="flex items-center space-x-2 text-slate-300">
                        <Droplets className="w-4 h-4 text-sky-400 shrink-0" />
                        <div>
                          <p className="text-[10px] text-slate-400">Humidity</p>
                          <p className="font-medium">{humidity}%</p>
                        </div>
                      </div>
                      <div className="flex items-center space-x-2 text-slate-300">
                        <Wind className="w-4 h-4 text-sky-400 shrink-0" />
                        <div>
                          <p className="text-[10px] text-slate-400">Wind</p>
                          <p className="font-medium">{formatSpeed(windSpeed)} {speedUnit} {windDir}</p>
                        </div>
                      </div>
                      <div className="flex items-center space-x-2 text-slate-300">
                        <Gauge className="w-4 h-4 text-sky-400 shrink-0" />
                        <div>
                          <p className="text-[10px] text-slate-400">Pressure</p>
                          <p className="font-medium">{pressure} hPa</p>
                        </div>
                      </div>
                      <div className="flex items-center space-x-2 text-slate-300">
                        <Eye className="w-4 h-4 text-sky-400 shrink-0" />
                        <div>
                          <p className="text-[10px] text-slate-400">Visibility</p>
                          <p className="font-medium">10 km</p>
                        </div>
                      </div>
                      <div className="flex items-center space-x-2 text-slate-300">
                        <Sun className="w-4 h-4 text-amber-400 shrink-0" />
                        <div>
                          <p className="text-[10px] text-slate-400">UV Index</p>
                          <p className="font-medium">{uvVal} ({uvBadge.label})</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Hourly Forecast */}
                <div className="glass-panel p-5">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                      🕒 Hourly Forecast
                    </span>
                    <button 
                      onClick={() => setActiveTab("Insights")}
                      className="text-xs text-slate-400 hover:text-white flex items-center"
                    >
                      Next 24 Hours <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between overflow-x-auto gap-3 py-1">
                    {hourlyData.map((item, idx) => (
                      <div
                        key={idx}
                        className="flex flex-col items-center min-w-[50px] space-y-2 text-xs"
                      >
                        <span className="text-[11px] text-slate-400">{item.time}</span>
                        <span className="text-lg">{item.icon}</span>
                        {item.rain ? (
                          <span className="text-[10px] text-sky-400 font-medium">💧 {item.rain}</span>
                        ) : (
                          <span className="h-4"></span>
                        )}
                        <span className="font-medium text-slate-200">{item.temp}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 7-Day Forecast */}
                <div className="glass-panel p-5">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                      📅 7-Day Forecast
                    </span>
                    <button 
                      onClick={() => setActiveTab("Insights")}
                      className="text-xs text-slate-400 hover:text-white flex items-center"
                    >
                      See More <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-7 gap-2">
                    {weeklyData.map((day, idx) => (
                      <div
                        key={idx}
                        className={`flex flex-col items-center p-3 rounded-xl transition ${
                          day.active ? "bg-white/10 border border-white/15" : "bg-white/5"
                        }`}
                      >
                        <span className="text-xs font-medium">{day.day}</span>
                        {day.sub && <span className="text-[10px] text-slate-400">{day.sub}</span>}
                        <span className="text-xl my-2">{day.icon}</span>
                        {day.rain ? (
                          <span className="text-[10px] text-sky-400 mb-1">💧 {day.rain}</span>
                        ) : (
                          <div className="h-4" />
                        )}
                        <span className="text-xs font-medium text-slate-300">{day.temp}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              {/* Right 4 Columns: Radar & Environmental Widgets */}
              <section className="col-span-12 lg:col-span-4 flex flex-col space-y-4">
                {/* Rain Map / Live Radar */}
                <RainMap
                  lat={coords.lat}
                  lon={coords.lon}
                  cityName={currentCity.split(',')[0]}
                  onExpand={() => setActiveTab("Maps")}
                />

                {/* Sun & Moon */}
                <div className="glass-panel p-4">
                  <div className="text-xs text-slate-300 font-medium mb-3">☀️ Sun & Moon</div>
                  
                  {/* Daylight Arc */}
                  <div className="relative h-16 w-full flex items-center justify-center mb-2">
                    <div className="w-44 h-20 border-t-2 border-amber-400/60 rounded-t-full absolute top-2" />
                    <div className="text-center absolute top-2">
                      <p className="text-[10px] text-slate-200 font-semibold">{daylightStr}</p>
                      <p className="text-[9px] text-slate-400">Daylight</p>
                    </div>
                  </div>

                  <div className="flex justify-between items-center text-xs text-slate-300">
                    <div>
                      <p className="text-[10px] text-slate-400">Sunrise</p>
                      <p className="font-semibold">{sunriseStr}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400 text-right">Sunset</p>
                      <p className="font-semibold">{sunsetStr}</p>
                    </div>
                  </div>
                  <div className="mt-3 p-2 bg-white/5 rounded-xl flex items-center justify-between text-[11px] text-slate-300">
                    <span className="flex items-center gap-1.5">
                      <span className="text-base">{getMoonPhase().icon}</span>
                      <span className="font-medium">{getMoonPhase().name}</span>
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">{getMoonPhase().illum}% illuminated</span>
                  </div>
                </div>

                {/* Air Quality */}
                <div className="glass-panel p-4">
                  <div className="flex justify-between items-center text-xs text-slate-300 mb-2">
                    <span>🍃 Air Quality</span>
                    <span className="text-[10px] text-slate-500 font-mono">Open-Meteo</span>
                  </div>
                  <div className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium border ${aqiBadge.bg} ${aqiBadge.text} ${aqiBadge.border}`}>
                    {aqiBadge.label} • {aqiVal} AQI
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1.5 mb-2 leading-relaxed">
                    {getAqiAdvisory(aqiVal)}
                  </p>
                  {/* AQI Gradient Bar with Pin */}
                  <div className="h-1.5 w-full rounded-full bg-gradient-to-r from-emerald-400 via-yellow-400 via-orange-400 to-purple-600 relative">
                    <div 
                      style={{ left: `${aqiPinPercent}%` }}
                      className="absolute -top-1 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white shadow-md border-2 border-emerald-500 transition-all duration-500" 
                    />
                  </div>
                </div>

                {/* UV Index */}
                <div className="glass-panel p-4">
                  <div className="flex justify-between items-center text-xs text-slate-300 mb-2">
                    <span>☀️ UV Index</span>
                    <span className="text-[10px] text-slate-500 font-mono">Index 0-12+</span>
                  </div>
                  <div className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium border ${uvBadge.bg} ${uvBadge.text} ${uvBadge.border}`}>
                    {uvVal} • {uvBadge.label}
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1.5 mb-2 leading-relaxed">
                    {getUvAdvisory(uvVal)}
                  </p>
                  {/* UV Gradient Slider with Pin */}
                  <div className="h-1.5 w-full rounded-full bg-gradient-to-r from-green-400 via-yellow-400 via-orange-400 to-rose-600 relative">
                    <div 
                      style={{ left: `${uvPinPercent}%` }}
                      className="absolute -top-1 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white shadow-md border-2 border-amber-500 transition-all duration-500" 
                    />
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* TAB 2: INTERACTIVE MAPS */}
          {activeTab === "Maps" && (
            <div className="max-w-6xl mx-auto space-y-4">
              <div className="bg-[#121a2b]/70 border border-white/10 rounded-2xl p-6 backdrop-blur-md">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                      <Compass className="w-5 h-5 text-sky-400" /> Interactive Radar & Location Map
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Live OpenStreetMap tiles for {currentCity} ({coords.lat.toFixed(4)}, {coords.lon.toFixed(4)})
                    </p>
                  </div>
                </div>
                <div className="h-[520px] rounded-xl overflow-hidden border border-white/10">
                  <WeatherMap 
                    location={{
                      lat: coords.lat,
                      lon: coords.lon,
                      name: currentCity.split(',')[0],
                      country: currentCity.split(',')[1] || ''
                    }} 
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: SAFETY ALERTS */}
          {activeTab === "Alerts" && (
            <div className="max-w-4xl mx-auto space-y-4">
              <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                <Bell className="w-5 h-5 text-amber-400" /> Active Weather & Health Advisories
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className={`p-4 rounded-2xl border ${aqiVal >= 100 ? 'bg-rose-500/10 border-rose-500/30' : 'bg-emerald-500/10 border-emerald-500/30'}`}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">Air Quality</span>
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${aqiBadge.bg} ${aqiBadge.text}`}>
                      AQI {aqiVal}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-white mb-1">{aqiBadge.label} Air Quality</p>
                  <p className="text-xs text-slate-300 leading-relaxed">{aqiBadge.desc}</p>
                </div>

                <div className={`p-4 rounded-2xl border ${uvVal >= 6 ? 'bg-amber-500/10 border-amber-500/30' : 'bg-white/5 border-white/10'}`}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">UV Radiation</span>
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${uvBadge.bg} ${uvBadge.text}`}>
                      UV {uvVal}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-white mb-1">{uvBadge.label} Sun Exposure</p>
                  <p className="text-xs text-slate-300 leading-relaxed">{uvBadge.desc}</p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: INSIGHTS & HISTORICAL CHARTS */}
          {activeTab === "Insights" && (
            <div className="max-w-6xl mx-auto space-y-6">
              <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                <BarChart2 className="w-5 h-5 text-sky-400" /> Climate Insights & Analytics
              </h2>
              {hourly?.time && (
                <div className="bg-[#121a2b]/70 border border-white/10 rounded-2xl p-5 backdrop-blur-md">
                  <h3 className="text-xs font-medium text-slate-300 mb-3">24-Hour Trend (Temperature & Rain Probability)</h3>
                  <WeatherChart hourlyData={hourly} />
                </div>
              )}
              <div className="bg-[#121a2b]/70 border border-white/10 rounded-2xl p-5 backdrop-blur-md">
                <h3 className="text-xs font-medium text-slate-300 mb-3">30-Day Historical Telemetry</h3>
                <HistoryChart cityName={currentCity.split(',')[0]} />
              </div>
            </div>
          )}

          {/* TAB 5: LOCATIONS */}
          {activeTab === "Locations" && (
            <div className="max-w-6xl mx-auto space-y-4">
              <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                <MapPin className="w-5 h-5 text-sky-400" /> Quick-Switch Locations
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                {POPULAR_CITIES.map((city) => (
                  <button
                    key={city.name}
                    onClick={() => {
                      fetchWeather(null, city.lat, city.lon);
                      setCurrentCity(`${city.name}, ${city.country}`);
                      setActiveTab("Weather");
                    }}
                    className={`p-4 rounded-2xl text-left border transition ${
                      currentCity.includes(city.name)
                        ? "bg-white/15 border-white/25 shadow-lg"
                        : "bg-[#121a2b]/70 border-white/5 hover:bg-white/5 hover:border-white/10"
                    }`}
                  >
                    <p className="text-[11px] text-slate-400">{city.country}</p>
                    <p className="text-sm font-semibold text-white mt-0.5">{city.name}</p>
                    <div className="flex items-center justify-between mt-3 text-xs text-sky-400 font-medium">
                      <span>View conditions</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* TAB 6: SETTINGS */}
          {activeTab === "Settings" && (
            <div className="max-w-2xl mx-auto space-y-4">
              <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                <Settings className="w-5 h-5 text-sky-400" /> Settings
              </h2>
              <div className="bg-[#121a2b]/70 border border-white/10 rounded-2xl p-5 backdrop-blur-md space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-white/5">
                  <div>
                    <p className="text-xs font-semibold text-white">Temperature Units</p>
                    <p className="text-[10px] text-slate-400">Toggle default unit for weather metrics</p>
                  </div>
                  <div className="flex bg-white/5 border border-white/10 rounded-full p-0.5 text-xs font-medium">
                    <button
                      onClick={() => setUnit("C")}
                      className={`px-2.5 py-1 rounded-full transition ${unit === "C" ? "bg-white/20 text-white" : "text-slate-400"}`}
                    >
                      °C
                    </button>
                    <button
                      onClick={() => setUnit("F")}
                      className={`px-2.5 py-1 rounded-full transition ${unit === "F" ? "bg-white/20 text-white" : "text-slate-400"}`}
                    >
                      °F
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between pb-3 border-b border-white/5">
                  <div>
                    <p className="text-xs font-semibold text-white">Live APIs</p>
                    <p className="text-[10px] text-slate-400">Open-Meteo Forecast, UV Index & Air Quality</p>
                  </div>
                  <span className="text-[11px] text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                    Active & Connected
                  </span>
                </div>

                {onSwitchToChat && (
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold text-white">Conversational Mode</p>
                      <p className="text-[10px] text-slate-400">Switch to the AI assistant with persona advisory</p>
                    </div>
                    <button
                      onClick={onSwitchToChat}
                      className="px-3 py-1.5 bg-sky-500/15 text-sky-400 border border-sky-500/25 rounded-xl text-xs font-medium hover:bg-sky-500/25 transition"
                    >
                      Open Ask AI
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
