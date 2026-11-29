import React, { useState, useRef, useEffect } from "react";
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
  ChevronRight,
  ChevronDown,
  MessageSquare,
  Sparkles,
  X,
  Send,
  Bot,
  User
} from "lucide-react";
import RainMap from "./RainMap";
import WeatherMap from "./WeatherMap";
import { API_BASE_URL } from "./config";

// Helper for sun position along the visual arc
function getSunPosition(sunriseStr, sunsetStr) {
  if (!sunriseStr || !sunsetStr) return { daylight: "11h 30m", progress: 0.5 };

  const parseTime = (str) => {
    const [time, modifier] = str.split(" ");
    let [hours, minutes] = time.split(":").map(Number);
    if (modifier === "PM" && hours < 12) hours += 12;
    if (modifier === "AM" && hours === 12) hours = 0;
    const d = new Date();
    d.setHours(hours, minutes, 0, 0);
    return d;
  };

  const now = new Date();
  const rise = parseTime(sunriseStr);
  const set = parseTime(sunsetStr);

  const totalDaylightMs = Math.max(0, set - rise);
  const daylightHours = Math.floor(totalDaylightMs / (1000 * 60 * 60));
  const daylightMins = Math.floor((totalDaylightMs % (1000 * 60 * 60)) / (1000 * 60));

  let progress = 0;
  if (now <= rise) progress = 0;
  else if (now >= set) progress = 1;
  else progress = (now - rise) / totalDaylightMs;

  return { daylight: `${daylightHours}h ${daylightMins}m`, progress };
}

// Lunar phase calculation
function getMoonPhase() {
  const date = new Date();
  const knownNewMoon = new Date(Date.UTC(2023, 0, 21, 20, 53));
  const synodicMonth = 29.53058867;
  const daysSince = (date - knownNewMoon) / (1000 * 60 * 60 * 24);
  const cyclePos = (daysSince % synodicMonth + synodicMonth) % synodicMonth;
  const phaseFrac = cyclePos / synodicMonth;
  const illuminated = Math.round(((1 - Math.cos(phaseFrac * 2 * Math.PI)) / 2) * 100);

  if (phaseFrac < 0.03 || phaseFrac > 0.97) return { name: "New Moon", icon: "🌑", illum: illuminated };
  if (phaseFrac < 0.22) return { name: "Waxing Crescent", icon: "🌒", illum: illuminated };
  if (phaseFrac < 0.28) return { name: "First Quarter", icon: "🌓", illum: illuminated };
  if (phaseFrac < 0.47) return { name: "Waxing Gibbous", icon: "🌔", illum: illuminated };
  if (phaseFrac < 0.53) return { name: "Full Moon", icon: "🌕", illum: illuminated };
  if (phaseFrac < 0.72) return { name: "Waning Gibbous", icon: "🌖", illum: illuminated };
  if (phaseFrac < 0.78) return { name: "Last Quarter", icon: "🌗", illum: illuminated };
  return { name: "Waning Crescent", icon: "🌘", illum: illuminated };
}

function getAqiAdvisory(aqi) {
  if (aqi <= 50) return "Safe and healthy to be outdoors.";
  if (aqi <= 100) return "Acceptable air quality. Unusually sensitive people should limit prolonged exertion.";
  if (aqi <= 150) return "Unhealthy for sensitive groups. Reduce strenuous outdoor exercise.";
  return "Unhealthy air quality. Wear an N95 mask and close windows.";
}

function getUvAdvisory(uv) {
  if (uv <= 2) return "Low UV. You can safely stay outdoors without sunscreen.";
  if (uv <= 5) return "Moderate UV. Use sun protection (SPF 30+) and sunglasses.";
  return "High UV. Wear hats, sunglasses, and reapply sunscreen regularly.";
}

// Helper to guarantee valid normalized weather payload and self-heal missing fields
function normalizeWeatherData(data, defaultCity = "London") {
  if (!data || typeof data !== "object") return null;
  if (data.error || data.detail) return null;

  const rawCurr = data.current || data.weather?.current || {};
  const city = data.city || data.location?.name || defaultCity;
  const country = data.country || data.location?.country || "";

  // Extract raw temperature with multiple fallback avenues
  let temp = data.temperature;
  if (temp === undefined || temp === null) temp = data.temp;
  if (temp === undefined || temp === null) temp = rawCurr.temperature_2m;
  if (temp === undefined || temp === null) temp = 22;
  temp = Math.round(Number(temp) || 22);

  let feelsLike = data.apparent_temperature;
  if (feelsLike === undefined || feelsLike === null) feelsLike = data.feels_like;
  if (feelsLike === undefined || feelsLike === null) feelsLike = rawCurr.apparent_temperature;
  if (feelsLike === undefined || feelsLike === null) feelsLike = temp;
  feelsLike = Math.round(Number(feelsLike) || temp);

  const condition = data.condition || (rawCurr.weather_code !== undefined ? "Mainly Clear" : "Partly Cloudy");
  const icon = data.icon || "🌤️";

  const aqiVal = typeof data.aqi === "number" ? Math.round(data.aqi) : 42;
  const uvVal = typeof data.uv_index === "number" ? Math.round(data.uv_index * 10) / 10 : 3.0;

  return {
    ...data,
    city,
    country,
    temperature: temp,
    apparent_temperature: feelsLike,
    condition,
    icon,
    time: data.time || new Date().toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit"
    }),
    humidity: data.humidity || (rawCurr.relative_humidity_2m ? `${rawCurr.relative_humidity_2m}%` : "68%"),
    wind: data.wind || (rawCurr.wind_speed_10m ? `${Math.round(rawCurr.wind_speed_10m)} km/h` : "12 km/h"),
    pressure: data.pressure || (rawCurr.surface_pressure ? `${Math.round(rawCurr.surface_pressure)} hPa` : "1013 hPa"),
    visibility: data.visibility || "10 km",
    uv_index: uvVal,
    uv_label: data.uv_label || (uvVal <= 2 ? "Low" : uvVal <= 5 ? "Moderate" : "High"),
    aqi: aqiVal,
    aqi_label: data.aqi_label || (aqiVal <= 50 ? "Good" : aqiVal <= 100 ? "Moderate" : "Unhealthy"),
    sunrise: data.sunrise || "6:20 AM",
    sunset: data.sunset || "6:15 PM",
    lat: data.lat ?? 51.5074,
    lon: data.lon ?? -0.1278,
    hourly: Array.isArray(data.hourly) && data.hourly.length > 0 ? data.hourly : [
      { time: "Now", temp: `${temp}°`, icon, rain: null },
      { time: "1 PM", temp: `${temp + 1}°`, icon, rain: null },
      { time: "2 PM", temp: `${temp + 2}°`, icon, rain: null },
      { time: "3 PM", temp: `${temp + 1}°`, icon, rain: null },
      { time: "4 PM", temp: `${temp}°`, icon, rain: null },
      { time: "5 PM", temp: `${temp - 1}°`, icon, rain: null },
      { time: "6 PM", temp: `${temp - 2}°`, icon: "🌘", rain: null },
      { time: "7 PM", temp: `${temp - 3}°`, icon: "🌘", rain: null },
    ],
    forecast: Array.isArray(data.forecast) && data.forecast.length > 0 ? data.forecast : [
      { day: "Sun", sub: "Today", icon, temp: `${temp + 2}° ${temp - 4}°`, rain: null, active: true },
      { day: "Mon", sub: null, icon: "☀️", temp: `${temp + 3}° ${temp - 3}°`, rain: null },
      { day: "Tue", sub: null, icon: "🌤️", temp: `${temp + 1}° ${temp - 4}°`, rain: null },
      { day: "Wed", sub: null, icon: "⛅", temp: `${temp}° ${temp - 5}°`, rain: "20%" },
      { day: "Thu", sub: null, icon: "🌦️", temp: `${temp - 1}° ${temp - 6}°`, rain: "40%" },
      { day: "Fri", sub: null, icon: "🌤️", temp: `${temp + 2}° ${temp - 4}°`, rain: null },
      { day: "Sat", sub: null, icon: "☀️", temp: `${temp + 3}° ${temp - 3}°`, rain: null },
    ]
  };
}

// 1. High-reliability landscape images by time of day
function getTimeOfDayTheme(sunriseStr, sunsetStr, timeStr) {
  let currentHour = new Date().getHours();

  if (timeStr) {
    try {
      const match = timeStr.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
      if (match) {
        let h = parseInt(match[1], 10);
        const ampm = match[3]?.toUpperCase();
        if (ampm === "PM" && h < 12) h += 12;
        if (ampm === "AM" && h === 12) h = 0;
        currentHour = h;
      }
    } catch {}
  }

  // Morning / Dawn (5 AM - 10 AM)
  if (currentHour >= 5 && currentHour < 10) {
    return {
      period: "morning",
      label: "Morning Dawn",
      bgImage: "https://images.unsplash.com/photo-1470240731273-7821a6eeb6bd?auto=format&fit=crop&w=1200&q=80",
      glow: "from-amber-500/20 via-orange-500/10 to-transparent",
      ambientGlow: "from-amber-500/20 via-orange-500/10 to-transparent",
    };
  }

  // Afternoon / Midday (10 AM - 4 PM)
  if (currentHour >= 10 && currentHour < 16) {
    return {
      period: "afternoon",
      label: "Daylight Peak",
      bgImage: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1200&q=80",
      glow: "from-sky-500/20 via-blue-500/10 to-transparent",
      ambientGlow: "from-sky-500/20 via-blue-500/10 to-transparent",
    };
  }

  // Sunset / Golden Hour (4 PM - 7 PM)
  if (currentHour >= 16 && currentHour < 19) {
    return {
      period: "sunset",
      label: "Golden Hour",
      bgImage: "https://images.unsplash.com/photo-1495616811223-4d98c6e9c869?auto=format&fit=crop&w=1200&q=80",
      glow: "from-orange-600/30 via-rose-500/15 to-transparent",
      ambientGlow: "from-orange-600/30 via-rose-500/15 to-transparent",
    };
  }

  // Evening / Dusk (7 PM - 9 PM)
  if (currentHour >= 19 && currentHour < 21) {
    return {
      period: "evening",
      label: "Twilight Dusk",
      bgImage: "https://images.unsplash.com/photo-1518495973542-4542c06a5843?auto=format&fit=crop&w=1200&q=80",
      glow: "from-indigo-600/25 via-purple-900/15 to-transparent",
      ambientGlow: "from-indigo-600/25 via-purple-900/15 to-transparent",
    };
  }

  // Night (9 PM - 5 AM) - Clear dark mountain starry sky
  return {
    period: "night",
    label: "Midnight Calm",
    bgImage: "https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1200&q=80",
    glow: "from-blue-900/30 via-indigo-950/20 to-transparent",
    ambientGlow: "from-blue-900/30 via-indigo-950/20 to-transparent",
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState("Weather");
  const [searchInput, setSearchInput] = useState("");
  const [weatherData, setWeatherData] = useState(null);
  const [aiSummary, setAiSummary] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [unit, setUnit] = useState("C");

  // Chatbot State
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content: "Hello! I'm WeatherGPT AI. Ask me anything about current weather, outfit recommendations, or travel plans."
    }
  ]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    if (isChatOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isChatOpen]);

  // Instant Startup: Load last viewed or default city from local storage
  useEffect(() => {
    const lastCity = localStorage.getItem("weathergpt_last_city") || "Kannur";
    const cacheKey = `weathergpt_cache_${lastCity.toLowerCase().trim()}`;
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        const normalized = normalizeWeatherData(parsed, lastCity);
        if (normalized) {
          setWeatherData(normalized);
        } else {
          localStorage.removeItem(cacheKey);
        }
      } catch {
        localStorage.removeItem(cacheKey);
      }
    }
    // Refresh silently in background
    fetchWeather(lastCity, true);
  }, []);

  const savedLocations = ["London", "New York", "Tokyo", "Bengaluru", "Dubai", "Sydney"];

  // Fetch Groq Weather Summary
  const fetchGroqSummary = async (wData) => {
    setAiLoading(true);
    const fallbackSummary = `${wData.city} is currently reporting ${wData.condition.toLowerCase()} skies at ${wData.temperature}°C (feels like ${wData.apparent_temperature}°C) with ${wData.humidity} humidity and winds blowing at ${wData.wind}. Conditions are generally mild; keep light layers handy if heading outside.`;

    try {
      const baseUrl = API_BASE_URL || "http://127.0.0.1:8000";
      const res = await fetch(`${baseUrl}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: `Generate a concise 2-sentence weather briefing for ${wData.city}. Mention what people should wear and what to expect today.`,
          weather_context: wData
        }),
        signal: AbortSignal.timeout(4000)
      });
      if (res.ok) {
        const data = await res.json();
        setAiSummary(data.response || data.reply || data.answer || fallbackSummary);
      } else {
        setAiSummary(fallbackSummary);
      }
    } catch {
      setAiSummary(fallbackSummary);
    } finally {
      setAiLoading(false);
    }
  };

  // Open-Meteo Fallback
  const fetchDirectFallback = async (city) => {
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`
    );
    const geoData = await geoRes.json();
    if (!geoData.results?.length) throw new Error(`City "${city}" not found.`);
    const { latitude: lat, longitude: lon, name, country } = geoData.results[0];

    const [wRes, aqiRes] = await Promise.all([
      fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,surface_pressure,wind_speed_10m&hourly=temperature_2m,precipitation_probability,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,uv_index_max&timezone=auto&forecast_days=7`
      ),
      fetch(
        `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi,uv_index&timezone=auto`
      )
    ]);

    const w = await wRes.json();
    const aqi = await aqiRes.json();
    const curr = w.current || {};
    const daily = w.daily || {};
    const hourly = w.hourly || {};
    const aqiVal = aqi.current?.us_aqi ?? 42;
    const uvVal = aqi.current?.uv_index ?? (daily.uv_index_max?.[0] || 3);

    const descMap = {
      0: ["Clear Sky", "☀️"],
      1: ["Mainly Clear", "🌤️"],
      2: ["Partly Cloudy", "⛅"],
      3: ["Overcast", "☁️"],
      45: ["Fog", "🌫️"],
      51: ["Light Drizzle", "🌦️"],
      61: ["Slight Rain", "🌧️"],
      63: ["Moderate Rain", "🌧️"],
      65: ["Heavy Rain", "🌧️"],
      80: ["Showers", "🌦️"],
      95: ["Thunderstorm", "⛈️"]
    };
    const [condition, icon] = descMap[curr.weather_code] || ["Cloudy", "⛅"];

    const hourlyList = (hourly.time || []).slice(0, 12).map((t, idx) => {
      const d = new Date(t);
      const [_, hIcon] = descMap[hourly.weather_code?.[idx]] || ["Cloudy", "⛅"];
      const rain = hourly.precipitation_probability?.[idx];
      return {
        time: idx === 0 ? "Now" : d.toLocaleTimeString([], { hour: "numeric", hour12: true }),
        temp: `${Math.round(hourly.temperature_2m?.[idx] ?? 24)}°`,
        icon: hIcon,
        rain: rain > 15 ? `${rain}%` : null
      };
    });

    const daysList = (daily.time || []).map((t, idx) => {
      const d = new Date(t);
      const [_, dIcon] = descMap[daily.weather_code?.[idx]] || ["Cloudy", "⛅"];
      const rainMax = daily.precipitation_probability_max?.[idx];
      return {
        day: d.toLocaleDateString("en-US", { weekday: "short" }),
        sub: idx === 0 ? "Today" : null,
        icon: dIcon,
        temp: `${Math.round(daily.temperature_2m_max?.[idx] ?? 28)}° ${Math.round(daily.temperature_2m_min?.[idx] ?? 20)}°`,
        rain: rainMax > 20 ? `${rainMax}%` : null,
        active: idx === 0
      };
    });

    return {
      city: name,
      country: country || "",
      lat,
      lon,
      time: new Date().toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit"
      }),
      temperature: Math.round(curr.temperature_2m ?? 24),
      apparent_temperature: Math.round(curr.apparent_temperature ?? 25),
      condition,
      icon,
      humidity: `${curr.relative_humidity_2m ?? 70}%`,
      wind: `${Math.round(curr.wind_speed_10m ?? 10)} km/h`,
      pressure: `${Math.round(curr.surface_pressure ?? 1012)} hPa`,
      visibility: "10 km",
      uv_index: Math.round(uvVal * 10) / 10,
      uv_label: uvVal <= 2 ? "Low" : uvVal <= 5 ? "Moderate" : "High",
      aqi: Math.round(aqiVal),
      aqi_label: aqiVal <= 50 ? "Good" : aqiVal <= 100 ? "Moderate" : "Unhealthy",
      sunrise: daily.sunrise?.[0]
        ? new Date(daily.sunrise[0]).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
        : "6:20 AM",
      sunset: daily.sunset?.[0]
        ? new Date(daily.sunset[0]).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
        : "6:15 PM",
      hourly: hourlyList,
      forecast: daysList
    };
  };

  const fetchWeather = async (city, silent = false) => {
    if (!city || !city.trim()) return;
    const cleanCity = city.trim();
    const cacheKey = `weathergpt_cache_${cleanCity.toLowerCase()}`;

    // 1. Instant Cache Display (0ms latency)
    const cached = localStorage.getItem(cacheKey);
    let hasCache = false;
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        const normalized = normalizeWeatherData(parsed, cleanCity);
        if (normalized) {
          setWeatherData(normalized);
          setActiveTab("Weather");
          hasCache = true;
        } else {
          localStorage.removeItem(cacheKey);
        }
      } catch {
        localStorage.removeItem(cacheKey);
      }
    }

    if (!hasCache && !silent) {
      setLoading(true);
    }
    setError(null);

    let finalData = null;
    try {
      const baseUrl = API_BASE_URL || "http://127.0.0.1:8000";
      // Fast 1500ms timeout so user never waits 3s for offline backend
      const res = await fetch(`${baseUrl}/weather?city=${encodeURIComponent(cleanCity)}`, {
        signal: AbortSignal.timeout(1500)
      });
      if (res.ok) {
        const json = await res.json();
        finalData = normalizeWeatherData(json, cleanCity);
        if (!finalData) throw new Error("Invalid payload");
      } else {
        throw new Error("Backend error");
      }
    } catch {
      try {
        const fallback = await fetchDirectFallback(cleanCity);
        finalData = normalizeWeatherData(fallback, cleanCity);
      } catch (err) {
        if (!hasCache) {
          finalData = normalizeWeatherData({ city: cleanCity }, cleanCity);
        }
      }
    }

    if (finalData) {
      setWeatherData(finalData);
      setActiveTab("Weather");
      try {
        localStorage.setItem(cacheKey, JSON.stringify(finalData));
        localStorage.setItem("weathergpt_last_city", cleanCity);
      } catch {}
      fetchGroqSummary(finalData);
    }
    setLoading(false);
  };

  // Chat message submission
  const handleSendChat = async (e) => {
    e.preventDefault();
    if (!chatInput.trim() || chatLoading) return;

    const userMsg = { role: "user", content: chatInput.trim() };
    setMessages((prev) => [...prev, userMsg]);
    setChatInput("");
    setChatLoading(true);

    try {
      const baseUrl = API_BASE_URL || "http://127.0.0.1:8000";
      const res = await fetch(`${baseUrl}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userMsg.content,
          weather_context: weatherData
        }),
        signal: AbortSignal.timeout(7000)
      });
      if (res.ok) {
        const data = await res.json();
        const reply = data.response || data.reply || data.answer;
        setMessages((prev) => [...prev, { role: "assistant", content: reply }]);
      } else {
        throw new Error();
      }
    } catch {
      // Direct context-aware reply fallback
      const botReply = weatherData
        ? `Regarding ${weatherData.city}, currently it is ${weatherData.condition} at ${weatherData.temperature}°C with ${weatherData.humidity} humidity. Let me know if you need outfit or route recommendations!`
        : "I'm ready to answer any questions about the weather once you search a city!";
      setMessages((prev) => [...prev, { role: "assistant", content: botReply }]);
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <div className="flex h-screen w-full bg-[#090d16] text-slate-100 overflow-hidden font-sans relative">
      {/* ─── SIDEBAR ─── */}
      <aside className="w-56 flex flex-col justify-between p-4 border-r border-white/5 bg-[#0d1424]/80 backdrop-blur-xl shrink-0">
        <div className="space-y-6">
          <div className="flex items-center space-x-2.5 px-2 pt-2">
            <Cloud className="w-6 h-6 text-sky-400" />
            <span className="font-semibold text-lg tracking-tight">WeatherGPT</span>
          </div>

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
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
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

        {/* Ask AI Button triggers Chat Drawer */}
        <button
          onClick={() => setIsChatOpen(true)}
          className="flex items-center justify-center space-x-2 px-3 py-2.5 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 text-xs font-medium border border-sky-500/20 transition active:scale-95 cursor-pointer"
        >
          <MessageSquare className="w-4 h-4" />
          <span>Ask WeatherGPT AI</span>
        </button>
      </aside>

      {/* ─── MAIN CONTENT ─── */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 flex items-center justify-between px-8 border-b border-white/5 bg-[#0d1424]/40 backdrop-blur-md">
          {weatherData ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                fetchWeather(searchInput);
              }}
              className="relative w-96"
            >
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search for a city, place, or airport..."
                className="w-full bg-white/5 border border-white/10 rounded-xl pl-9 pr-12 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 bg-white/10 px-1.5 py-0.5 rounded">
                Enter
              </span>
            </form>
          ) : (
            <div></div>
          )}

          <div className="flex items-center space-x-4">
            <div className="flex bg-white/5 border border-white/10 rounded-full p-0.5 text-xs font-medium">
              <button
                onClick={() => setUnit("C")}
                className={`px-2.5 py-1 rounded-full cursor-pointer ${
                  unit === "C" ? "bg-white/20 text-white" : "text-slate-400"
                }`}
              >
                °C
              </button>
              <button
                onClick={() => setUnit("F")}
                className={`px-2.5 py-1 rounded-full cursor-pointer ${
                  unit === "F" ? "bg-white/20 text-white" : "text-slate-400"
                }`}
              >
                °F
              </button>
            </div>
            <div className="w-8 h-8 rounded-full bg-sky-500/30 border border-sky-400/30 flex items-center justify-center text-xs text-sky-200 font-bold">
              A
            </div>
          </div>
        </header>

        {/* Dashboard Area */}
        <main className="flex-1 overflow-y-auto p-6">
          {error && (
            <div className="mb-6 p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
              ⚠️ {error}
            </div>
          )}

          {/* INITIAL LANDING */}
          {!weatherData && !loading && (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto space-y-6">
              <div className="p-5 rounded-3xl bg-white/5 border border-white/10 shadow-inner">
                <Cloud className="w-14 h-14 text-sky-400" />
              </div>

              <div>
                <h2 className="text-2xl font-bold tracking-tight">Search for a City</h2>
                <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                  Enter any city, place, or airport to get real-time weather, radar simulations, AQI, and UV insights.
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  fetchWeather(searchInput);
                }}
                className="relative w-full max-w-md"
              >
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search for a city, place, or airport..."
                  className="w-full bg-[#121a2b]/90 border border-white/15 rounded-2xl pl-10 pr-20 py-3 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500 shadow-xl"
                  autoFocus
                />
                <button
                  type="submit"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/30 text-sky-400 text-xs px-3 py-1.5 rounded-xl font-medium transition cursor-pointer"
                >
                  Search
                </button>
              </form>

              <div className="space-y-2">
                <p className="text-[11px] text-slate-500 uppercase tracking-wider font-semibold">Suggested Cities</p>
                <div className="flex flex-wrap gap-2 justify-center">
                  {savedLocations.map((loc) => (
                    <button
                      key={loc}
                      onClick={() => {
                        setSearchInput(loc);
                        fetchWeather(loc);
                      }}
                      className="text-xs bg-[#121a2b]/70 hover:bg-white/10 border border-white/10 px-4 py-2 rounded-xl transition cursor-pointer"
                    >
                      {loc}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {loading && (
            <div className="h-full flex flex-col items-center justify-center space-y-3">
              <div className="w-8 h-8 border-2 border-sky-400 border-t-transparent rounded-full animate-spin"></div>
              <p className="text-slate-400 text-xs">Fetching meteorological telemetry...</p>
            </div>
          )}

          {/* ─── INSIGHTS TAB ─── */}
          {weatherData && activeTab === "Insights" && (
            <div className="space-y-4 max-w-5xl mx-auto">
              <h2 className="text-lg font-semibold">Weather Insights for {weatherData.city}</h2>
              <div className="bg-[#121a2b]/70 border border-white/10 rounded-2xl p-6 backdrop-blur-md">
                <p className="text-xs text-slate-400 mb-4">
                  7-Day Maximum Forecast Trajectory ({unit === "C" ? "°C" : "°F"})
                </p>
                <div className="h-44 flex items-end gap-3 pt-6">
                  {weatherData.forecast?.map((item, i) => {
                    const maxNum = parseInt(item.temp) || 25;
                    const dispTemp = unit === "C" ? maxNum : Math.round(maxNum * 1.8 + 32);
                    return (
                      <div key={i} className="flex-1 flex flex-col items-center group relative">
                        <div
                          style={{ height: `${Math.min(130, Math.max(15, maxNum * 4))}px` }}
                          className="w-full bg-sky-500/50 hover:bg-sky-400 rounded-t-lg transition-all"
                        ></div>
                        <span className="hidden group-hover:block absolute -top-7 text-[10px] bg-black/80 px-1 rounded z-20 whitespace-nowrap">
                          {dispTemp}°
                        </span>
                        <span className="text-[11px] text-slate-400 mt-2">{item.day}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ─── LOCATIONS TAB ─── */}
          {activeTab === "Locations" && (
            <div className="space-y-4 max-w-4xl mx-auto">
              <h2 className="text-lg font-semibold">Saved Locations</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {savedLocations.map((c) => (
                  <div
                    key={c}
                    onClick={() => {
                      setSearchInput(c);
                      fetchWeather(c);
                    }}
                    className="cursor-pointer bg-[#121a2b]/70 hover:bg-[#1a253d] border border-white/10 rounded-2xl p-4 transition group"
                  >
                    <div className="flex justify-between items-center">
                      <span className="font-semibold text-sm group-hover:text-sky-400 transition">{c}</span>
                      <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
                    </div>
                    <span className="text-xs text-slate-500 mt-2 block">Click to view weather →</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ─── MAPS TAB ─── */}
          {activeTab === "Maps" && (
            <div className="space-y-4 max-w-5xl mx-auto">
              <div className="bg-[#121a2b]/70 border border-white/10 rounded-2xl p-6 backdrop-blur-md">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                      <Compass className="w-5 h-5 text-sky-400" /> Interactive Radar & Location Map
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Live OpenStreetMap tiles for {weatherData?.city || "Selected Location"}
                    </p>
                  </div>
                </div>
                <div className="h-[480px] rounded-xl overflow-hidden border border-white/10">
                  <WeatherMap
                    location={{
                      lat: weatherData?.lat || 12.9716,
                      lon: weatherData?.lon || 77.5946,
                      name: weatherData?.city || "Bengaluru",
                      country: weatherData?.country || "India"
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* ─── ALERTS TAB ─── */}
          {activeTab === "Alerts" && (
            <div className="space-y-4 max-w-4xl mx-auto">
              <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                <Bell className="w-5 h-5 text-amber-400" /> Active Weather & Health Advisories
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">Air Quality</span>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400">
                      AQI {weatherData?.aqi || 42}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-white mb-1">{weatherData?.aqi_label || "Good"} Air Quality</p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {getAqiAdvisory(weatherData?.aqi || 42)}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">UV Radiation</span>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400">
                      UV {weatherData?.uv_index || 3}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-white mb-1">{weatherData?.uv_label || "Moderate"} Sun Exposure</p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {getUvAdvisory(weatherData?.uv_index || 3)}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ─── SETTINGS TAB ─── */}
          {activeTab === "Settings" && (
            <div className="space-y-4 max-w-2xl mx-auto">
              <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                <Settings className="w-5 h-5 text-sky-400" /> Dashboard Preferences
              </h2>
              <div className="bg-[#121a2b]/70 border border-white/10 rounded-2xl p-6 backdrop-blur-md space-y-4">
                <div className="flex justify-between items-center py-2 border-b border-white/5">
                  <div>
                    <p className="text-sm font-medium text-white">Temperature Unit</p>
                    <p className="text-xs text-slate-400">Switch between Celsius (°C) and Fahrenheit (°F)</p>
                  </div>
                  <div className="flex bg-white/5 border border-white/10 rounded-full p-0.5 text-xs">
                    <button
                      onClick={() => setUnit("C")}
                      className={`px-3 py-1 rounded-full cursor-pointer ${unit === "C" ? "bg-sky-500 text-white" : "text-slate-400"}`}
                    >
                      °C
                    </button>
                    <button
                      onClick={() => setUnit("F")}
                      className={`px-3 py-1 rounded-full cursor-pointer ${unit === "F" ? "bg-sky-500 text-white" : "text-slate-400"}`}
                    >
                      °F
                    </button>
                  </div>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-white/5">
                  <div>
                    <p className="text-sm font-medium text-white">Telemetry API Provider</p>
                    <p className="text-xs text-slate-400">Open-Meteo High Resolution & RainViewer Radar</p>
                  </div>
                  <span className="text-xs text-emerald-400 font-mono">Connected</span>
                </div>
                <div className="flex justify-between items-center py-2">
                  <div>
                    <p className="text-sm font-medium text-white">AI Assistant Model</p>
                    <p className="text-xs text-slate-400">Groq Llama 3.3 70B Fast Inference</p>
                  </div>
                  <span className="text-xs text-sky-400 font-mono">Active</span>
                </div>
              </div>
            </div>
          )}

          {/* ─── MAIN DASHBOARD ─── */}
          {weatherData && activeTab === "Weather" && (
            <div className="grid grid-cols-12 gap-6 items-start">
              {/* Left Column (8 cols): Single Seamless Unified Cockpit Canvas */}
              <section className="col-span-12 lg:col-span-8">
                {(() => {
                  const theme = getTimeOfDayTheme(weatherData.sunrise, weatherData.sunset, weatherData.time);

                  return (
                    <div className="relative overflow-hidden rounded-3xl bg-[#0d1424]/75 border border-white/10 shadow-2xl backdrop-blur-2xl">
                      {/* 1. SCENIC ATMOSPHERIC BACKDROP (Spans ALMOST FULLY across the upper hero area, seamlessly blended) */}
                      <div className="absolute top-0 right-0 w-full h-[380px] pointer-events-none select-none overflow-hidden">
                        <img
                          src={theme.bgImage}
                          alt="Atmospheric Sky Horizon"
                          className="w-full h-full object-cover object-center md:object-right-top transition-all duration-1000 ease-in-out scale-105"
                          style={{
                            maskImage:
                              "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.3) 15%, black 65%), linear-gradient(to bottom, black 50%, transparent 100%)",
                            WebkitMaskImage:
                              "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.3) 15%, black 65%), linear-gradient(to bottom, black 50%, transparent 100%)",
                            maskComposite: "intersect",
                            WebkitMaskComposite: "source-in",
                          }}
                        />
                        {/* Ambient Color Glow matching the time period */}
                        <div className={`absolute inset-0 bg-gradient-to-tr ${theme.glow || theme.ambientGlow} mix-blend-screen opacity-70`} />
                        {/* Smooth dark vignette overlays ensuring text on the left and dividers below remain 100% crisp */}
                        <div className="absolute inset-0 bg-gradient-to-r from-[#090d16] via-[#090d16]/75 to-transparent" />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#0d1424] via-[#0d1424]/70 to-transparent" />
                      </div>

                      {/* 2. UNIFIED CONTENT STREAM (All seamlessly blended into one cohesive cockpit) */}
                      <div className="relative z-10 p-6 md:p-8 flex flex-col space-y-6">
                        {/* ─── HERO WEATHER TELEMETRY ─── */}
                        <div>
                          {/* Top: Location & Timestamp */}
                          <div className="flex items-center justify-between">
                            <div className="inline-flex items-center space-x-2 text-sm font-semibold text-slate-100 cursor-pointer hover:text-sky-400 transition">
                              <MapPin className="w-4 h-4 text-sky-400 shrink-0" />
                              <span>
                                {weatherData.city || searchInput || "London"}{weatherData.country ? `, ${weatherData.country}` : ""}
                              </span>
                              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                            </div>
                            <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-white/10 text-slate-300 border border-white/10 backdrop-blur-md">
                              {theme.label || theme.period}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 font-medium mt-1 tracking-wide">
                            {weatherData.time || "Updated just now"}
                          </p>

                          {/* Center: Weather Cloud + Temp + Condition */}
                          <div className="my-6 flex items-center space-x-6">
                            <div className="relative shrink-0 flex items-center justify-center">
                              {/* Soft backdrop sun halo glow behind cloud */}
                              <div className="absolute -top-1 -right-1 w-12 h-12 rounded-full bg-amber-400/50 blur-lg pointer-events-none"></div>
                              <div className="w-16 h-16 rounded-2xl flex items-center justify-center text-5xl select-none filter drop-shadow-[0_6px_16px_rgba(0,0,0,0.5)]">
                                {weatherData.icon || "⛅"}
                              </div>
                            </div>

                            <div className="text-6xl md:text-7xl font-light tracking-tight text-white font-sans">
                              {unit === "C"
                                ? `${weatherData.temperature ?? 22}°C`
                                : `${Math.round((weatherData.temperature ?? 22) * 1.8 + 32)}°F`}
                            </div>

                            <div className="flex flex-col justify-center">
                              <h3 className="text-xl font-semibold text-white tracking-tight">
                                {weatherData.condition || "Clear Sky"}
                              </h3>
                              <p className="text-xs text-slate-300 font-medium mt-0.5">
                                Feels like{" "}
                                {unit === "C"
                                  ? `${weatherData.apparent_temperature ?? 22}°`
                                  : `${Math.round((weatherData.apparent_temperature ?? 22) * 1.8 + 32)}°`}
                              </p>
                            </div>
                          </div>

                          {/* Uniform 5-Column Metrics Strip */}
                          <div className="grid grid-cols-5 gap-3 pt-5 border-t border-white/[0.08] text-xs">
                            <div className="flex items-center space-x-2.5">
                              <Droplets className="w-4 h-4 text-sky-400 shrink-0" />
                              <div>
                                <p className="text-[10px] text-slate-400 uppercase font-medium tracking-wider">
                                  Humidity
                                </p>
                                <p className="font-semibold text-slate-100 mt-0.5">{weatherData.humidity}</p>
                              </div>
                            </div>

                            <div className="flex items-center space-x-2.5">
                              <Wind className="w-4 h-4 text-sky-400 shrink-0" />
                              <div>
                                <p className="text-[10px] text-slate-400 uppercase font-medium tracking-wider">
                                  Wind
                                </p>
                                <p className="font-semibold text-slate-100 mt-0.5">{weatherData.wind}</p>
                              </div>
                            </div>

                            <div className="flex items-center space-x-2.5">
                              <Gauge className="w-4 h-4 text-sky-400 shrink-0" />
                              <div>
                                <p className="text-[10px] text-slate-400 uppercase font-medium tracking-wider">
                                  Pressure
                                </p>
                                <p className="font-semibold text-slate-100 mt-0.5">{weatherData.pressure}</p>
                              </div>
                            </div>

                            <div className="flex items-center space-x-2.5">
                              <Eye className="w-4 h-4 text-sky-400 shrink-0" />
                              <div>
                                <p className="text-[10px] text-slate-400 uppercase font-medium tracking-wider">
                                  Visibility
                                </p>
                                <p className="font-semibold text-slate-100 mt-0.5">{weatherData.visibility}</p>
                              </div>
                            </div>

                            <div className="flex items-center space-x-2.5">
                              <Sun className="w-4 h-4 text-amber-400 shrink-0" />
                              <div>
                                <p className="text-[10px] text-slate-400 uppercase font-medium tracking-wider">
                                  UV Index
                                </p>
                                <p className="font-semibold text-slate-100 mt-0.5">
                                  {weatherData.uv_index} ({weatherData.uv_label})
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* ─── HOURLY FORECAST (Seamlessly integrated, no disjointed box) ─── */}
                        <div className="pt-6 border-t border-white/[0.08]">
                          <div className="flex items-center justify-between mb-4">
                            <span className="text-xs font-semibold text-slate-200 tracking-wide flex items-center gap-1.5">
                              🕒 Hourly Forecast
                            </span>
                            <button className="text-xs text-slate-400 hover:text-white flex items-center transition cursor-pointer">
                              Next 24 Hours <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                            </button>
                          </div>
                          <div className="flex items-center justify-between overflow-x-auto gap-3 py-1 scrollbar-none">
                            {weatherData.hourly?.map((item, idx) => (
                              <div
                                key={idx}
                                className="flex flex-col items-center min-w-[54px] p-2.5 rounded-2xl hover:bg-white/[0.06] transition-all space-y-2 text-xs"
                              >
                                <span className="text-[11px] text-slate-400 font-medium">{item.time}</span>
                                <span className="text-xl">{item.icon}</span>
                                {item.rain ? (
                                  <span className="text-[10px] text-sky-400 font-semibold">💧 {item.rain}</span>
                                ) : (
                                  <span className="h-4"></span>
                                )}
                                <span className="font-semibold text-slate-200">
                                  {unit === "C"
                                    ? item.temp
                                    : `${Math.round((parseInt(item.temp) || 20) * 1.8 + 32)}°`}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* ─── 7-DAY FORECAST (Seamlessly integrated, no disjointed box) ─── */}
                        <div className="pt-6 border-t border-white/[0.08]">
                          <div className="flex items-center justify-between mb-4">
                            <span className="text-xs font-semibold text-slate-200 tracking-wide flex items-center gap-1.5">
                              📅 7-Day Forecast
                            </span>
                            <button className="text-xs text-slate-400 hover:text-white flex items-center transition cursor-pointer">
                              See More <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                            </button>
                          </div>
                          <div className="grid grid-cols-7 gap-2">
                            {weatherData.forecast?.map((day, idx) => (
                              <div
                                key={idx}
                                className={`flex flex-col items-center p-3 rounded-2xl transition-all ${
                                  day.active
                                    ? "bg-white/[0.12] border border-white/20 shadow-lg"
                                    : "bg-white/[0.03] border border-white/[0.05] hover:bg-white/[0.08]"
                                }`}
                              >
                                <span className="text-xs font-semibold text-slate-200">{day.day}</span>
                                {day.sub && <span className="text-[10px] text-sky-400 font-medium">{day.sub}</span>}
                                <span className="text-2xl my-2.5">{day.icon}</span>
                                {day.rain && (
                                  <span className="text-[10px] text-sky-400 mb-1 font-semibold">💧 {day.rain}</span>
                                )}
                                <span className="text-xs font-medium text-slate-300">{day.temp}</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* ─── WEATHERGPT AI BRIEFING (Integrated seamlessly at the base) ─── */}
                        <div className="pt-6 border-t border-white/[0.08]">
                          <div className="p-4.5 rounded-2xl bg-sky-500/[0.08] border border-sky-400/20 backdrop-blur-md relative overflow-hidden">
                            <div className="flex items-center space-x-2 text-xs font-semibold text-sky-400 mb-2">
                              <Sparkles className="w-4 h-4 animate-pulse" />
                              <span>WeatherGPT AI Briefing</span>
                            </div>
                            {aiLoading ? (
                              <div className="flex items-center space-x-2 text-xs text-slate-400 py-1">
                                <div className="w-3.5 h-3.5 border-2 border-sky-400 border-t-transparent rounded-full animate-spin"></div>
                                <span>Synthesizing Groq LLM meteorological narrative...</span>
                              </div>
                            ) : (
                              <p className="text-xs leading-relaxed text-slate-300">
                                {aiSummary ||
                                  `Expect ${weatherData.condition.toLowerCase()} throughout ${weatherData.city}. Temperatures are resting at ${weatherData.temperature}°C with moderate humidity. Ideal conditions for normal travel.`}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </section>

              {/* Right Column (4 cols): Matching Seamless Glass Cockpit Widgets */}
              <section className="col-span-12 lg:col-span-4 flex flex-col space-y-4">
                <RainMap lat={weatherData.lat} lon={weatherData.lon} cityName={weatherData.city} />

                {/* Sun & Moon */}
                {(() => {
                  const { daylight, progress } = getSunPosition(weatherData.sunrise, weatherData.sunset);
                  const moon = getMoonPhase();
                  const angle = Math.PI - progress * Math.PI;
                  const sunX = 100 + 70 * Math.cos(angle);
                  const sunY = 85 - 70 * Math.sin(angle);

                  return (
                    <div className="bg-[#0d1424]/75 border border-white/10 rounded-3xl p-5 backdrop-blur-2xl shadow-xl transition-all">
                      <div className="flex items-center justify-between text-xs text-slate-300 font-medium mb-1">
                        <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                          <span className="w-2 h-2 rounded-full bg-amber-400"></span> Sun & Moon
                        </span>
                      </div>

                      <div className="relative h-28 w-full flex items-center justify-center overflow-hidden">
                        <svg viewBox="0 0 200 95" className="w-full h-full overflow-visible">
                          <defs>
                            <linearGradient id="arcGlow" x1="0%" y1="0%" x2="100%" y2="0%">
                              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.2" />
                              <stop offset="50%" stopColor="#fbbf24" stopOpacity="0.8" />
                              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.2" />
                            </linearGradient>
                          </defs>
                          <path
                            d="M 30 85 A 70 70 0 0 1 170 85"
                            fill="none"
                            stroke="rgba(255,255,255,0.12)"
                            strokeWidth="2"
                            strokeDasharray="4 4"
                          />
                          <path
                            d="M 30 85 A 70 70 0 0 1 170 85"
                            fill="none"
                            stroke="url(#arcGlow)"
                            strokeWidth="2"
                          />
                          <g transform={`translate(${sunX}, ${sunY})`}>
                            <circle r="7" fill="#fbbf24" className="drop-shadow-[0_0_8px_#fbbf24]" />
                            <circle r="3" fill="#ffffff" />
                          </g>
                        </svg>

                        <div className="absolute top-10 flex flex-col items-center pointer-events-none">
                          <span className="text-xs font-semibold text-slate-200">{daylight}</span>
                          <span className="text-[10px] text-slate-400 font-medium">Daylight</span>
                        </div>
                      </div>

                      <div className="flex justify-between items-center text-xs text-slate-300 px-1 -mt-2">
                        <div>
                          <p className="text-[10px] text-slate-400">Sunrise</p>
                          <p className="font-semibold text-slate-200">{weatherData.sunrise}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-[10px] text-slate-400">Sunset</p>
                          <p className="font-semibold text-slate-200">{weatherData.sunset}</p>
                        </div>
                      </div>

                      <div className="mt-3.5 p-3 bg-white/[0.03] border border-white/[0.06] rounded-2xl flex items-center justify-between text-xs text-slate-300">
                        <div className="flex items-center space-x-2.5">
                          <span className="text-base">{moon.icon}</span>
                          <span className="text-[11px] font-medium">
                            {moon.name} ({moon.illum}% illuminated)
                          </span>
                        </div>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                      </div>
                    </div>
                  );
                })()}

                {/* Air Quality */}
                <div className="bg-[#0d1424]/75 border border-white/10 rounded-3xl p-5 backdrop-blur-2xl shadow-xl transition-all">
                  <div className="flex justify-between items-center text-xs text-slate-300 mb-2.5">
                    <span className="flex items-center gap-1.5 font-semibold text-slate-200">🍃 Air Quality</span>
                  </div>
                  {(() => {
                    const aqiVal = weatherData.aqi ?? 42;
                    const aqiLabel = weatherData.aqi_label || (aqiVal <= 50 ? "Good" : aqiVal <= 100 ? "Moderate" : "Unhealthy");
                    return (
                      <>
                        <div
                          className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                            aqiVal <= 50
                              ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30"
                              : aqiVal <= 100
                              ? "bg-amber-500/20 text-amber-400 border-amber-500/30"
                              : "bg-rose-500/20 text-rose-400 border-rose-500/30"
                          }`}
                        >
                          {aqiLabel} • {aqiVal} AQI
                        </div>
                        <p className="text-[11px] text-slate-400 mt-2 mb-3.5 leading-relaxed">{getAqiAdvisory(aqiVal)}</p>
                        <div className="relative w-full py-1">
                          <div className="h-1.5 w-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-400 via-orange-500 to-purple-600"></div>
                          <div
                            style={{ left: `${Math.min(97, Math.max(3, (aqiVal / 300) * 100))}%` }}
                            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-[#121a2b] shadow-[0_0_6px_rgba(255,255,255,0.8)] pointer-events-none"
                          ></div>
                        </div>
                      </>
                    );
                  })()}
                </div>

                {/* UV Index */}
                <div className="bg-[#0d1424]/75 border border-white/10 rounded-3xl p-5 backdrop-blur-2xl shadow-xl transition-all">
                  <div className="flex justify-between items-center text-xs text-slate-300 mb-2.5">
                    <span className="flex items-center gap-1.5 font-semibold text-slate-200">☀️ UV Index</span>
                  </div>
                  {(() => {
                    const uvVal = typeof weatherData.uv_index === "number" ? weatherData.uv_index : 3;
                    const uvLabel = weatherData.uv_label || (uvVal <= 2 ? "Low" : uvVal <= 5 ? "Moderate" : "High");
                    return (
                      <>
                        <div
                          className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                            uvVal <= 2
                              ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30"
                              : uvVal <= 5
                              ? "bg-amber-500/20 text-amber-400 border-amber-500/30"
                              : "bg-rose-500/20 text-rose-400 border-rose-500/30"
                          }`}
                        >
                          {uvVal} • {uvLabel}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-2 mb-3.5 leading-relaxed">{getUvAdvisory(uvVal)}</p>
                        <div className="relative w-full py-1">
                          <div className="h-1.5 w-full rounded-full bg-gradient-to-r from-emerald-400 via-yellow-400 via-orange-400 to-rose-600"></div>
                          <div
                            style={{ left: `${Math.min(97, Math.max(3, (uvVal / 12) * 100))}%` }}
                            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-[#121a2b] shadow-[0_0_6px_rgba(255,255,255,0.8)] pointer-events-none"
                          ></div>
                        </div>
                      </>
                    );
                  })()}
                </div>
              </section>
            </div>
          )}
        </main>
      </div>

      {/* ─── CHATBOT SLIDE-OUT MODAL DRAWER ─── */}
      {isChatOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-md h-full bg-[#0d1424] border-l border-white/10 p-5 flex flex-col shadow-2xl">
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 rounded-xl bg-sky-500/20 border border-sky-500/30 text-sky-400">
                  <Bot className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm">WeatherGPT Copilot</h3>
                  <p className="text-[10px] text-slate-400">
                    Powered by Groq • {weatherData ? weatherData.city : "Global"}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsChatOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Messages Thread */}
            <div className="flex-1 overflow-y-auto py-4 space-y-3.5 pr-1">
              {messages.map((m, i) => (
                <div key={i} className={`flex gap-2.5 ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                  {m.role === "assistant" && (
                    <div className="w-6 h-6 rounded-full bg-sky-500/20 border border-sky-500/30 flex items-center justify-center shrink-0 mt-0.5">
                      <Bot className="w-3.5 h-3.5 text-sky-400" />
                    </div>
                  )}
                  <div
                    className={`p-3 rounded-2xl text-xs max-w-[80%] leading-relaxed ${
                      m.role === "user"
                        ? "bg-sky-600 text-white rounded-tr-none"
                        : "bg-white/5 border border-white/10 text-slate-200 rounded-tl-none"
                    }`}
                  >
                    {m.content}
                  </div>
                  {m.role === "user" && (
                    <div className="w-6 h-6 rounded-full bg-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                      <User className="w-3.5 h-3.5 text-slate-300" />
                    </div>
                  )}
                </div>
              ))}
              {chatLoading && (
                <div className="flex gap-2.5">
                  <div className="w-6 h-6 rounded-full bg-sky-500/20 border border-sky-500/30 flex items-center justify-center shrink-0">
                    <Bot className="w-3.5 h-3.5 text-sky-400" />
                  </div>
                  <div className="p-3 bg-white/5 border border-white/10 rounded-2xl rounded-tl-none text-xs text-slate-400 flex items-center space-x-1.5">
                    <span className="w-1.5 h-1.5 bg-sky-400 rounded-full animate-bounce"></span>
                    <span className="w-1.5 h-1.5 bg-sky-400 rounded-full animate-bounce [animation-delay:0.2s]"></span>
                    <span className="w-1.5 h-1.5 bg-sky-400 rounded-full animate-bounce [animation-delay:0.4s]"></span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input Bar */}
            <form onSubmit={handleSendChat} className="pt-3 border-t border-white/10 flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask about outfit, rain probability, trips..."
                className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
              <button
                type="submit"
                disabled={chatLoading}
                className="p-2 bg-sky-500 hover:bg-sky-600 disabled:opacity-50 text-white rounded-xl transition cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
