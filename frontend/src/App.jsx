import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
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
  User,
  Trash2,
  Plus,
  AlertTriangle,
  CheckCircle2,
  Info,
} from "lucide-react";
import RainMap from "./RainMap";
import WeatherMap from "./WeatherMap";
import WeatherChart from "./WeatherChart";
import HistoryChart from "./HistoryChart";
import { API_BASE_URL } from "./config";
import {
  getSunPosition,
  getMoonPhase,
  getAqiAdvisory,
  getUvAdvisory,
  getTimeOfDayTheme,
} from "./sunMoonUtils";

const DEFAULT_LOCATIONS = ["London", "New York", "Tokyo", "Bengaluru", "Dubai", "Sydney"];
const COMPASS_DIRS = [
  "N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
  "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW",
];

function degreesToCompass(deg) {
  if (deg === null || deg === undefined || Number.isNaN(Number(deg))) return "";
  return COMPASS_DIRS[Math.floor((Number(deg) + 11.25) / 22.5) % 16];
}

function getWmoDescription(code, isDay = 1) {
  const clearIcon = isDay ? "☀️" : "🌙";
  const mainlyClearIcon = isDay ? "🌤️" : "🌙";
  const partlyCloudyIcon = isDay ? "⛅" : "☁️";
  const map = {
    0: ["Clear Sky", clearIcon],
    1: ["Mainly Clear", mainlyClearIcon],
    2: ["Partly Cloudy", partlyCloudyIcon],
    3: ["Overcast", "☁️"],
    45: ["Fog", "🌫️"],
    48: ["Rime Fog", "🌫️"],
    51: ["Light Drizzle", "🌦️"],
    53: ["Drizzle", "🌦️"],
    55: ["Dense Drizzle", "🌧️"],
    56: ["Freezing Drizzle", "🌧️"],
    57: ["Dense Freezing Drizzle", "🌧️"],
    61: ["Slight Rain", "🌧️"],
    63: ["Moderate Rain", "🌧️"],
    65: ["Heavy Rain", "🌧️"],
    66: ["Freezing Rain", "🌧️"],
    67: ["Heavy Freezing Rain", "🌧️"],
    71: ["Slight Snow", "🌨️"],
    73: ["Moderate Snow", "❄️"],
    75: ["Heavy Snow", "❄️"],
    77: ["Snow Grains", "❄️"],
    80: ["Light Showers", "🌦️"],
    81: ["Rain Showers", "🌧️"],
    82: ["Heavy Showers", "⛈️"],
    85: ["Snow Showers", "🌨️"],
    86: ["Heavy Snow Showers", "❄️"],
    95: ["Thunderstorm", "⛈️"],
    96: ["Thunderstorm with Hail", "⛈️"],
    99: ["Severe Hailstorm", "⛈️"],
  };
  return map[code] || ["Partly Cloudy", partlyCloudyIcon];
}

function getUvLabel(uv) {
  if (uv <= 2) return "Low";
  if (uv <= 5) return "Moderate";
  if (uv <= 7) return "High";
  if (uv <= 10) return "Very High";
  return "Extreme";
}

function getAqiLabel(aqi) {
  if (aqi === null || aqi === undefined) return "Unavailable";
  if (aqi <= 50) return "Good";
  if (aqi <= 100) return "Moderate";
  if (aqi <= 150) return "Sensitive";
  if (aqi <= 200) return "Unhealthy";
  if (aqi <= 300) return "Very Unhealthy";
  return "Hazardous";
}

function formatTemp(valC, unit, withSymbol = true) {
  if (valC === null || valC === undefined || Number.isNaN(Number(valC))) return "--";
  const num = Number(valC);
  const converted = unit === "F" ? Math.round((num * 9) / 5 + 32) : Math.round(num);
  return withSymbol ? `${converted}°${unit}` : `${converted}°`;
}

function formatIsoClock(isoStr, fallback = "--:--") {
  if (!isoStr || typeof isoStr !== "string") return fallback;
  const match = isoStr.match(/T(\d{2}):(\d{2})/);
  if (!match) return fallback;
  const h24 = parseInt(match[1], 10);
  const m = match[2];
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 || 12;
  return `${h12}:${m} ${period}`;
}

function formatIsoDateTime(isoStr) {
  if (!isoStr || typeof isoStr !== "string") return null;
  const match = isoStr.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!match) return null;
  const [, year, month, day, hour, minute] = match;
  const d = new Date(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute));
  const datePart = d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const h24 = Number(hour);
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 || 12;
  return {
    display: `${datePart} • ${h12}:${minute} ${period}`,
    hour: h24,
  };
}

// Validate and normalize real weather telemetry (returns null for error/incomplete payloads)
function normalizeWeatherData(data, fallbackCity = "") {
  if (!data || typeof data !== "object") return null;
  if (data.error || data.detail) return null;

  const rawCurr = data.current || {};
  const city = data.city || data.location?.name || "";
  const rawTemp =
    data.temperature !== undefined && data.temperature !== null
      ? data.temperature
      : rawCurr.temperature_2m;

  if (!city || rawTemp === undefined || rawTemp === null || Number.isNaN(Number(rawTemp))) {
    return null;
  }

  const tempC = Math.round(Number(rawTemp));
  const rawFeels =
    data.apparent_temperature !== undefined && data.apparent_temperature !== null
      ? data.apparent_temperature
      : rawCurr.apparent_temperature;
  const feelsC =
    rawFeels !== undefined && rawFeels !== null && !Number.isNaN(Number(rawFeels))
      ? Math.round(Number(rawFeels))
      : tempC;

  const isDay = data.is_day ?? rawCurr.is_day ?? 1;
  const [fallbackCond, fallbackIcon] = getWmoDescription(rawCurr.weather_code, isDay);

  const aqiVal =
    data.aqi !== undefined && data.aqi !== null && !Number.isNaN(Number(data.aqi))
      ? Math.round(Number(data.aqi))
      : null;

  const uvVal =
    data.uv_index !== undefined && data.uv_index !== null && !Number.isNaN(Number(data.uv_index))
      ? Math.round(Number(data.uv_index) * 10) / 10
      : 0;

  const parsedTime = formatIsoDateTime(data.local_time_iso || rawCurr.time);

  const hourly = Array.isArray(data.hourly)
    ? data.hourly.map((item) => {
        const tc =
          item.temp_c !== undefined && item.temp_c !== null
            ? Number(item.temp_c)
            : Number.parseInt(item.temp, 10);
        const validTemp = Number.isFinite(tc) ? Math.round(tc) : null;
        const rainProb =
          item.rain_prob !== undefined && item.rain_prob !== null
            ? Number(item.rain_prob)
            : Number.parseInt(item.rain, 10) || 0;
        return {
          ...item,
          temp_c: validTemp,
          temp: validTemp !== null ? `${validTemp}°` : "--",
          rain_prob: rainProb,
          rain: rainProb > 10 ? `${rainProb}%` : null,
        };
      })
    : [];

  const forecast = Array.isArray(data.forecast)
    ? data.forecast.map((day) => {
        let maxC = day.max_c;
        let minC = day.min_c;
        if ((maxC === undefined || maxC === null) && typeof day.temp === "string") {
          const nums = day.temp.match(/-?\d+/g);
          if (nums && nums.length >= 1) maxC = Number(nums[0]);
          if (nums && nums.length >= 2) minC = Number(nums[1]);
        }
        const rainProb =
          day.rain_prob !== undefined && day.rain_prob !== null
            ? Number(day.rain_prob)
            : Number.parseInt(day.rain, 10) || 0;
        return {
          ...day,
          max_c: Number.isFinite(Number(maxC)) ? Math.round(Number(maxC)) : null,
          min_c: Number.isFinite(Number(minC)) ? Math.round(Number(minC)) : null,
          rain_prob: rainProb,
          rain: rainProb > 15 ? `${rainProb}%` : null,
        };
      })
    : [];

  return {
    ...data,
    city: city || fallbackCity,
    country: data.country || data.location?.country || "",
    temperature: tempC,
    apparent_temperature: feelsC,
    condition: data.condition || fallbackCond,
    icon: data.icon || fallbackIcon,
    is_day: isDay,
    time: data.time || parsedTime?.display || "Updated just now",
    local_hour:
      typeof data.local_hour === "number" ? data.local_hour : (parsedTime?.hour ?? null),
    humidity: data.humidity || (rawCurr.relative_humidity_2m != null ? `${Math.round(rawCurr.relative_humidity_2m)}%` : "--"),
    wind: data.wind || (rawCurr.wind_speed_10m != null ? `${Math.round(rawCurr.wind_speed_10m)} km/h` : "--"),
    pressure: data.pressure || (rawCurr.surface_pressure != null ? `${Math.round(rawCurr.surface_pressure)} hPa` : "--"),
    visibility: data.visibility || "10 km",
    uv_index: uvVal,
    uv_label: getUvLabel(uvVal),
    aqi: aqiVal,
    aqi_label: aqiVal !== null ? getAqiLabel(aqiVal) : "Unavailable",
    sunrise: data.sunrise || "6:20 AM",
    sunset: data.sunset || "6:15 PM",
    lat: Number.isFinite(Number(data.lat)) ? Number(data.lat) : 12.9716,
    lon: Number.isFinite(Number(data.lon)) ? Number(data.lon) : 77.5946,
    hourly,
    forecast,
  };
}

function buildSmartBriefing(wData, unit) {
  if (!wData) return "";
  const tempText = formatTemp(wData.temperature, unit);
  const feelsText = formatTemp(wData.apparent_temperature, unit);
  const condLower = (wData.condition || "clear").toLowerCase();
  const maxRain = Math.max(0, ...(wData.hourly || []).slice(0, 12).map((h) => h.rain_prob || 0));

  let advice = "Light, comfortable clothing fits today's conditions.";
  if (wData.temperature >= 33) {
    advice = "Wear breathable fabrics, seek shade midday, and stay well hydrated.";
  } else if (wData.temperature <= 8) {
    advice = "Bundle up with warm layers, a coat, and gloves if heading outside.";
  } else if (wData.temperature <= 15) {
    advice = "A light jacket or sweater is recommended, especially after sunset.";
  } else if (maxRain >= 50 || /rain|drizzle|shower|storm/.test(condLower)) {
    advice = "Pack an umbrella or waterproof jacket before heading out.";
  }

  const rainNote = maxRain >= 30 ? ` Rain chances peak around ${maxRain}% in the next 12 hours.` : "";
  return `${wData.city} is currently experiencing ${condLower} at ${tempText} (feels like ${feelsText}) with ${wData.humidity} humidity and winds at ${wData.wind}.${rainNote} ${advice}`;
}

function computeActiveAlerts(weatherData) {
  if (!weatherData) return [];
  const list = [];

  const maxRain12h = Math.max(
    0,
    ...(weatherData.hourly || []).slice(0, 12).map((h) => h.rain_prob || 0)
  );
  if (maxRain12h >= 70) {
    list.push({
      level: "high",
      category: "Precipitation",
      badge: `${maxRain12h}%`,
      title: "Heavy Rain Likely",
      message: `Precipitation probability reaches ${maxRain12h}% in the next 12 hours. Plan indoor alternatives or carry waterproof gear.`,
    });
  } else if (maxRain12h >= 40) {
    list.push({
      level: "moderate",
      category: "Precipitation",
      badge: `${maxRain12h}%`,
      title: "Rain Expected",
      message: `Rain probability peaks at ${maxRain12h}% in the next 12 hours. Keep an umbrella handy.`,
    });
  }

  const windNum = Number.parseFloat(weatherData.wind);
  if (Number.isFinite(windNum) && windNum >= 40) {
    list.push({
      level: "high",
      category: "Wind",
      badge: weatherData.wind,
      title: "Strong Wind Advisory",
      message: `Sustained winds around ${weatherData.wind}. Secure loose outdoor items and use caution when driving.`,
    });
  }

  if (weatherData.temperature >= 38) {
    list.push({
      level: "high",
      category: "Heat",
      badge: `${weatherData.temperature}°C`,
      title: "Extreme Heat Warning",
      message: "Dangerous heat conditions. Stay hydrated, avoid peak afternoon sun, and check on vulnerable individuals.",
    });
  } else if (weatherData.temperature <= 5) {
    list.push({
      level: "moderate",
      category: "Cold",
      badge: `${weatherData.temperature}°C`,
      title: "Cold Weather Advisory",
      message: "Chilly conditions expected. Wear insulated layers and watch for slippery patches overnight.",
    });
  }

  if (weatherData.aqi !== null && weatherData.aqi !== undefined) {
    if (weatherData.aqi >= 151) {
      list.push({
        level: "high",
        category: "Air Quality",
        badge: `AQI ${weatherData.aqi}`,
        title: `${weatherData.aqi_label} Air Quality`,
        message: getAqiAdvisory(weatherData.aqi),
      });
    } else if (weatherData.aqi >= 101) {
      list.push({
        level: "moderate",
        category: "Air Quality",
        badge: `AQI ${weatherData.aqi}`,
        title: `${weatherData.aqi_label} Air Quality`,
        message: getAqiAdvisory(weatherData.aqi),
      });
    }
  }

  if (weatherData.uv_index >= 8) {
    list.push({
      level: "high",
      category: "UV Radiation",
      badge: `UV ${weatherData.uv_index}`,
      title: `${weatherData.uv_label} UV Index`,
      message: getUvAdvisory(weatherData.uv_index),
    });
  } else if (weatherData.uv_index >= 6) {
    list.push({
      level: "moderate",
      category: "UV Radiation",
      badge: `UV ${weatherData.uv_index}`,
      title: `${weatherData.uv_label} UV Index`,
      message: getUvAdvisory(weatherData.uv_index),
    });
  }

  return list;
}

function loadInitialWeather() {
  try {
    const lastCity = localStorage.getItem("weathergpt_last_city") || "Kannur";
    const cacheKey = `weathergpt_cache_${lastCity.toLowerCase().trim()}`;
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
      const normalized = normalizeWeatherData(JSON.parse(cached), lastCity);
      if (normalized) return normalized;
      localStorage.removeItem(cacheKey);
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function loadSavedLocations() {
  try {
    const raw = localStorage.getItem("weathergpt_saved_locations");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_LOCATIONS;
}

function severityClasses(level) {
  if (level === "high") return "bg-rose-500/15 border-rose-500/30 text-rose-300";
  if (level === "moderate") return "bg-amber-500/15 border-amber-500/30 text-amber-300";
  return "bg-emerald-500/15 border-emerald-500/30 text-emerald-300";
}

function severityBadgeClasses(level) {
  if (level === "high") return "bg-rose-500/20 text-rose-300 border-rose-500/30";
  if (level === "moderate") return "bg-amber-500/20 text-amber-300 border-amber-500/30";
  return "bg-emerald-500/20 text-emerald-300 border-emerald-500/30";
}

async function fetchDirectOpenMeteo(city) {
  const geoRes = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`,
    { signal: AbortSignal.timeout(8000) }
  );
  if (!geoRes.ok) throw new Error("Unable to reach location search service.");
  const geoData = await geoRes.json();
  if (!geoData.results?.length) {
    const notFoundErr = new Error(`City "${city}" not found. Check spelling and try again.`);
    notFoundErr.code = "NOT_FOUND";
    throw notFoundErr;
  }

  const { latitude: lat, longitude: lon, name, country } = geoData.results[0];

  const [wRes, aqiRes] = await Promise.allSettled([
    fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m,visibility&hourly=temperature_2m,precipitation_probability,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,uv_index_max&timezone=auto&forecast_days=7`,
      { signal: AbortSignal.timeout(8000) }
    ),
    fetch(
      `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi,uv_index,pm2_5,pm10&timezone=auto`,
      { signal: AbortSignal.timeout(6000) }
    ),
  ]);

  if (wRes.status !== "fulfilled" || !wRes.value.ok) {
    throw new Error("Weather telemetry service is currently unavailable.");
  }

  const w = await wRes.value.json();
  if (w.error || !w.current) {
    throw new Error(w.reason || "Weather service returned incomplete data.");
  }

  let aqi = {};
  if (aqiRes.status === "fulfilled" && aqiRes.value.ok) {
    const parsed = await aqiRes.value.json();
    if (!parsed.error) aqi = parsed;
  }

  const curr = w.current;
  const daily = w.daily || {};
  const hourly = w.hourly || {};
  const isDay = curr.is_day ?? 1;
  const [condition, icon] = getWmoDescription(curr.weather_code, isDay);

  const aqiVal = aqi.current?.us_aqi ?? null;
  const uvVal = aqi.current?.uv_index ?? daily.uv_index_max?.[0] ?? 0;

  // Slice hourly forecast starting from the city's actual current local hour
  const allTimes = hourly.time || [];
  let startIdx = 0;
  if (curr.time && curr.time.length >= 13) {
    const prefix = curr.time.slice(0, 13);
    const found = allTimes.findIndex((t) => typeof t === "string" && t.startsWith(prefix));
    if (found >= 0) startIdx = found;
  }

  const hourlyList = allTimes.slice(startIdx, startIdx + 24).map((t, idx) => {
    const hIsDay = hourly.is_day?.[startIdx + idx] ?? isDay;
    const [, hIcon] = getWmoDescription(hourly.weather_code?.[startIdx + idx], hIsDay);
    const rain = hourly.precipitation_probability?.[startIdx + idx] ?? 0;
    const rawT = hourly.temperature_2m?.[startIdx + idx];
    const tempC = rawT !== undefined && rawT !== null ? Math.round(rawT) : null;
    return {
      time: idx === 0 ? "Now" : formatIsoClock(t).replace(":00 ", " "),
      temp: tempC !== null ? `${tempC}°` : "--",
      temp_c: tempC,
      icon: hIcon,
      rain: rain > 10 ? `${Math.round(rain)}%` : null,
      rain_prob: Math.round(rain),
    };
  });

  const daysList = (daily.time || []).map((t, idx) => {
    const parts = t.split("-").map(Number);
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    const [, dIcon] = getWmoDescription(daily.weather_code?.[idx], 1);
    const rainMax = daily.precipitation_probability_max?.[idx] ?? 0;
    const maxC = daily.temperature_2m_max?.[idx] != null ? Math.round(daily.temperature_2m_max[idx]) : null;
    const minC = daily.temperature_2m_min?.[idx] != null ? Math.round(daily.temperature_2m_min[idx]) : null;
    return {
      day: d.toLocaleDateString("en-US", { weekday: "short" }),
      sub: idx === 0 ? "Today" : null,
      icon: dIcon,
      temp: `${maxC !== null ? `${maxC}°` : "--"} ${minC !== null ? `${minC}°` : "--"}`,
      max_c: maxC,
      min_c: minC,
      rain: rainMax > 15 ? `${Math.round(rainMax)}%` : null,
      rain_prob: Math.round(rainMax),
      active: idx === 0,
    };
  });

  const parsedTime = formatIsoDateTime(curr.time);
  const visRaw = curr.visibility;
  const visKm = visRaw != null ? Math.round((Number(visRaw) / 1000) * 10) / 10 : 10;
  const windDir = degreesToCompass(curr.wind_direction_10m);
  const windSpeed = curr.wind_speed_10m != null ? Math.round(curr.wind_speed_10m) : null;

  return {
    city: name,
    country: country || "",
    lat,
    lon,
    timezone: w.timezone || "",
    time: parsedTime?.display || new Date().toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }),
    local_time_iso: curr.time,
    local_hour: parsedTime?.hour ?? null,
    is_day: isDay,
    temperature: Math.round(curr.temperature_2m),
    apparent_temperature: Math.round(curr.apparent_temperature ?? curr.temperature_2m),
    condition,
    icon,
    humidity: curr.relative_humidity_2m != null ? `${Math.round(curr.relative_humidity_2m)}%` : "--",
    wind: windSpeed !== null ? `${windSpeed} km/h${windDir ? ` ${windDir}` : ""}` : "--",
    wind_dir: windDir,
    pressure: curr.surface_pressure != null ? `${Math.round(curr.surface_pressure)} hPa` : "--",
    visibility: `${visKm} km`,
    uv_index: Math.round(uvVal * 10) / 10,
    uv_label: getUvLabel(uvVal),
    aqi: aqiVal !== null ? Math.round(aqiVal) : null,
    aqi_label: getAqiLabel(aqiVal),
    sunrise: formatIsoClock(daily.sunrise?.[0], "6:20 AM"),
    sunset: formatIsoClock(daily.sunset?.[0], "6:15 PM"),
    hourly: hourlyList,
    forecast: daysList,
    raw_hourly: hourly,
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState("Weather");
  const [searchInput, setSearchInput] = useState("");
  const [weatherData, setWeatherData] = useState(loadInitialWeather);
  const [aiSummary, setAiSummary] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showFullHourly, setShowFullHourly] = useState(false);
  const [unit, setUnit] = useState(() => {
    try {
      const saved = localStorage.getItem("weathergpt_unit");
      return saved === "F" ? "F" : "C";
    } catch {
      return "C";
    }
  });

  const [savedLocations, setSavedLocations] = useState(loadSavedLocations);
  const [newCityInput, setNewCityInput] = useState("");

  // Live backend health check for Settings tab
  const [backendStatus, setBackendStatus] = useState({ checked: false, online: false, groq: false });

  // Chatbot State
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content:
        "Hello! I'm WeatherGPT AI. Ask me anything about current weather, outfit recommendations, or travel plans.",
    },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);

  const messagesEndRef = useRef(null);
  const fetchIdRef = useRef(0);

  const handleSetUnit = (nextUnit) => {
    setUnit(nextUnit);
    try {
      localStorage.setItem("weathergpt_unit", nextUnit);
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    if (isChatOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isChatOpen]);

  useEffect(() => {
    if (activeTab !== "Settings") return;
    const controller = new AbortController();
    fetch(`${API_BASE_URL}/`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setBackendStatus({ checked: true, online: true, groq: Boolean(data.groq_configured) });
        } else {
          setBackendStatus({ checked: true, online: false, groq: false });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setBackendStatus({ checked: true, online: false, groq: false });
        }
      });
    return () => controller.abort();
  }, [activeTab]);

  const fetchGroqSummary = useCallback(async (wData, currentUnit, reqId) => {
    setAiLoading(true);
    const fallbackSummary = buildSmartBriefing(wData, currentUnit);
    try {
      const res = await fetch(`${API_BASE_URL}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: `Generate a concise 2-sentence weather briefing for ${wData.city}. Mention what people should wear and what to expect today.`,
          weather_context: wData,
        }),
        signal: AbortSignal.timeout(5000),
      });
      if (reqId !== fetchIdRef.current) return;
      if (res.ok) {
        const data = await res.json();
        setAiSummary(data.response || data.reply || data.answer || fallbackSummary);
      } else {
        setAiSummary(fallbackSummary);
      }
    } catch {
      if (reqId === fetchIdRef.current) {
        setAiSummary(fallbackSummary);
      }
    } finally {
      if (reqId === fetchIdRef.current) {
        setAiLoading(false);
      }
    }
  }, []);

  const fetchWeather = useCallback(
    async (city, silent = false) => {
      if (!city || !city.trim()) return;
      const cleanCity = city.trim();
      const cacheKey = `weathergpt_cache_${cleanCity.toLowerCase()}`;
      const reqId = ++fetchIdRef.current;

      let hasCache = false;
      try {
        const cached = localStorage.getItem(cacheKey);
        if (cached) {
          const normalized = normalizeWeatherData(JSON.parse(cached), cleanCity);
          if (normalized) {
            setWeatherData(normalized);
            setActiveTab("Weather");
            hasCache = true;
          } else {
            localStorage.removeItem(cacheKey);
          }
        }
      } catch {
        localStorage.removeItem(cacheKey);
      }

      if (!hasCache && !silent) {
        setLoading(true);
      }
      setError(null);
      setAiSummary("");

      let finalData = null;
      let cityNotFoundMsg = null;

      try {
        const res = await fetch(`${API_BASE_URL}/weather?city=${encodeURIComponent(cleanCity)}`, {
          signal: AbortSignal.timeout(2500),
        });
        if (res.ok) {
          const json = await res.json();
          finalData = normalizeWeatherData(json, cleanCity);
          if (!finalData) throw new Error("Invalid telemetry payload");
        } else if (res.status === 404) {
          const errJson = await res.json().catch(() => ({}));
          cityNotFoundMsg = errJson.detail || `City "${cleanCity}" not found.`;
        } else {
          throw new Error(`Backend returned ${res.status}`);
        }
      } catch {
        // Fallback directly to Open-Meteo if local FastAPI backend is offline or unreachable
        try {
          const fallback = await fetchDirectOpenMeteo(cleanCity);
          finalData = normalizeWeatherData(fallback, cleanCity);
        } catch (fallbackErr) {
          if (fallbackErr?.code === "NOT_FOUND") {
            cityNotFoundMsg = fallbackErr.message;
          } else if (!hasCache) {
            setError(fallbackErr?.message || "Failed to load weather data. Check your connection.");
          }
        }
      }

      if (reqId !== fetchIdRef.current) return;

      if (cityNotFoundMsg) {
        setError(cityNotFoundMsg);
        setLoading(false);
        return;
      }

      if (finalData) {
        setWeatherData(finalData);
        setActiveTab("Weather");
        try {
          localStorage.setItem(cacheKey, JSON.stringify(finalData));
          localStorage.setItem("weathergpt_last_city", finalData.city);
        } catch {
          // Ignore storage quota errors
        }
        void fetchGroqSummary(finalData, unit, reqId);
      }

      setLoading(false);
    },
    [fetchGroqSummary, unit]
  );

  // Refresh the initial city silently on first mount
  const didInitialRefresh = useRef(false);
  useEffect(() => {
    if (didInitialRefresh.current) return;
    didInitialRefresh.current = true;
    const lastCity = localStorage.getItem("weathergpt_last_city") || "Kannur";
    void fetchWeather(lastCity, true);
  }, [fetchWeather]);

  const activeAlerts = useMemo(() => computeActiveAlerts(weatherData), [weatherData]);

  const handleAddLocation = (e) => {
    e.preventDefault();
    const trimmed = newCityInput.trim();
    if (!trimmed) return;
    if (!savedLocations.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      const updated = [...savedLocations, trimmed];
      setSavedLocations(updated);
      try {
        localStorage.setItem("weathergpt_saved_locations", JSON.stringify(updated));
      } catch {
        // Ignore storage errors
      }
    }
    setNewCityInput("");
  };

  const handleRemoveLocation = (cityToRemove) => {
    const updated = savedLocations.filter((c) => c !== cityToRemove);
    setSavedLocations(updated);
    try {
      localStorage.setItem("weathergpt_saved_locations", JSON.stringify(updated));
    } catch {
      // Ignore storage errors
    }
  };

  const handleClearCache = () => {
    try {
      Object.keys(localStorage)
        .filter((k) => k.startsWith("weathergpt_cache_"))
        .forEach((k) => localStorage.removeItem(k));
    } catch {
      // Ignore storage errors
    }
    if (weatherData?.city) {
      void fetchWeather(weatherData.city, false);
    }
  };

  const handleSendChat = async (e) => {
    e.preventDefault();
    if (!chatInput.trim() || chatLoading) return;

    const userMsg = { role: "user", content: chatInput.trim() };
    setMessages((prev) => [...prev, userMsg]);
    setChatInput("");
    setChatLoading(true);

    try {
      const res = await fetch(`${API_BASE_URL}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userMsg.content,
          weather_context: weatherData,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const data = await res.json();
        const reply = data.response || data.reply || data.answer;
        if (reply) {
          setMessages((prev) => [...prev, { role: "assistant", content: reply }]);
          return;
        }
      }
      throw new Error("Empty chat reply");
    } catch {
      const botReply = weatherData
        ? buildSmartBriefing(weatherData, unit)
        : "I'm ready to answer weather questions once you search a city!";
      setMessages((prev) => [...prev, { role: "assistant", content: botReply }]);
    } finally {
      setChatLoading(false);
    }
  };

  const navItems = [
    { name: "Weather", icon: Cloud },
    { name: "Maps", icon: Compass },
    { name: "Alerts", icon: Bell, badge: activeAlerts.length || null },
    { name: "Insights", icon: BarChart2 },
    { name: "Locations", icon: MapPin },
    { name: "Settings", icon: Settings },
  ];

  // Hourly items displayed on main dashboard (12h default or 24h expanded)
  const displayedHourly = showFullHourly
    ? weatherData?.hourly || []
    : (weatherData?.hourly || []).slice(0, 12);

  return (
    <div className="flex flex-col md:flex-row h-screen w-full bg-[#090d16] text-slate-100 overflow-hidden font-sans relative">
      {/* ─── DESKTOP SIDEBAR ─── */}
      <aside className="hidden md:flex w-56 flex-col justify-between p-4 border-r border-white/5 bg-[#0d1424]/80 backdrop-blur-xl shrink-0">
        <div className="space-y-6">
          <button
            type="button"
            onClick={() => setActiveTab("Weather")}
            className="flex items-center space-x-2.5 px-2 pt-2 cursor-pointer"
          >
            <Cloud className="w-6 h-6 text-sky-400" />
            <span className="font-semibold text-lg tracking-tight">WeatherGPT</span>
          </button>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.name;
              return (
                <button
                  key={item.name}
                  type="button"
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
                    <span className="bg-amber-500 text-black text-[11px] font-bold px-1.5 py-0.5 leading-none rounded-full">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <button
          type="button"
          onClick={() => setIsChatOpen(true)}
          className="flex items-center justify-center space-x-2 px-3 py-2.5 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 text-xs font-medium border border-sky-500/20 transition active:scale-95 cursor-pointer"
        >
          <MessageSquare className="w-4 h-4" />
          <span>Ask WeatherGPT AI</span>
        </button>
      </aside>

      {/* ─── MAIN CONTENT ─── */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        <header className="h-16 flex items-center justify-between gap-3 px-4 md:px-8 border-b border-white/5 bg-[#0d1424]/40 backdrop-blur-md shrink-0">
          {weatherData ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (searchInput.trim()) {
                  void fetchWeather(searchInput);
                  setSearchInput("");
                }
              }}
              className="relative flex-1 max-w-sm"
            >
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search for a city..."
                className="w-full bg-white/5 border border-white/10 rounded-xl pl-9 pr-14 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
              />
              <button
                type="submit"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-300 bg-white/10 hover:bg-white/20 px-1.5 py-0.5 rounded cursor-pointer transition"
              >
                Enter
              </button>
            </form>
          ) : (
            <div className="flex items-center space-x-2 md:hidden">
              <Cloud className="w-5 h-5 text-sky-400" />
              <span className="font-semibold text-sm">WeatherGPT</span>
            </div>
          )}

          <div className="flex items-center space-x-3 shrink-0">
            <button
              type="button"
              onClick={() => setIsChatOpen(true)}
              className="md:hidden p-2 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400 cursor-pointer"
              aria-label="Open AI chat"
            >
              <MessageSquare className="w-4 h-4" />
            </button>
            <div className="flex bg-white/5 border border-white/10 rounded-full p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => handleSetUnit("C")}
                className={`px-2.5 py-1 rounded-full cursor-pointer transition ${
                  unit === "C" ? "bg-white/20 text-white" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                °C
              </button>
              <button
                type="button"
                onClick={() => handleSetUnit("F")}
                className={`px-2.5 py-1 rounded-full cursor-pointer transition ${
                  unit === "F" ? "bg-white/20 text-white" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                °F
              </button>
            </div>
          </div>
        </header>

        {/* Dashboard Area */}
        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          {error && (
            <div className="mb-5 p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center justify-between gap-3">
              <span>⚠️ {error}</span>
              <button
                type="button"
                onClick={() => setError(null)}
                className="text-rose-300 hover:text-white cursor-pointer shrink-0"
                aria-label="Dismiss error"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* INITIAL LANDING */}
          {!weatherData && !loading && activeTab === "Weather" && (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto space-y-6">
              <div className="p-5 rounded-3xl bg-white/5 border border-white/10 shadow-inner">
                <Cloud className="w-14 h-14 text-sky-400" />
              </div>

              <div>
                <h2 className="text-2xl font-bold tracking-tight">Search for a City</h2>
                <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                  Enter any city, place, or airport to get real-time weather, live rain radar, AQI, and UV insights.
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void fetchWeather(searchInput);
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
                <p className="text-[11px] text-slate-500 uppercase tracking-wider font-semibold">
                  Suggested Cities
                </p>
                <div className="flex flex-wrap gap-2 justify-center">
                  {savedLocations.map((loc) => (
                    <button
                      key={loc}
                      type="button"
                      onClick={() => {
                        setSearchInput("");
                        void fetchWeather(loc);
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

          {loading && !weatherData && (
            <div className="h-full flex flex-col items-center justify-center space-y-3">
              <div className="w-8 h-8 border-2 border-sky-400 border-t-transparent rounded-full animate-spin" />
              <p className="text-slate-400 text-xs">Fetching meteorological telemetry...</p>
            </div>
          )}

          {/* ─── INSIGHTS TAB ─── */}
          {activeTab === "Insights" && (
            <div className="space-y-5 max-w-5xl mx-auto">
              {weatherData ? (
                <>
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-semibold text-white">
                      Weather Insights for {weatherData.city}
                    </h2>
                    <span className="text-xs text-slate-400">Units: °{unit}</span>
                  </div>

                  {/* Normalized 7-Day High Temperature Bars */}
                  <div className="bg-[#0d1424]/75 border border-white/10 rounded-3xl p-6 backdrop-blur-2xl shadow-xl">
                    <p className="text-xs text-slate-400 mb-4">
                      7-Day Maximum Temperature Trajectory (°{unit})
                    </p>
                    {(() => {
                      const maxValues = (weatherData.forecast || [])
                        .map((d) => d.max_c)
                        .filter((v) => v !== null && v !== undefined && Number.isFinite(v));
                      const hi = maxValues.length ? Math.max(...maxValues) : 30;
                      const lo = maxValues.length ? Math.min(...maxValues) : 10;
                      const span = Math.max(1, hi - lo);
                      return (
                        <div className="h-48 flex items-end gap-3 pt-8">
                          {(weatherData.forecast || []).map((item, i) => {
                            const maxNum = item.max_c;
                            const pct =
                              maxNum !== null && maxNum !== undefined
                                ? (maxNum - lo) / span
                                : 0.5;
                            const barPx = Math.round(28 + pct * 110);
                            return (
                              <div
                                key={`${item.day}-${i}`}
                                className="flex-1 flex flex-col items-center group relative"
                              >
                                <span className="text-[11px] font-medium text-sky-300 mb-1.5">
                                  {formatTemp(maxNum, unit, false)}
                                </span>
                                <div
                                  style={{ height: `${barPx}px` }}
                                  className="w-full max-w-[56px] bg-gradient-to-t from-sky-600/50 to-sky-400/80 group-hover:from-sky-500/70 group-hover:to-cyan-300 rounded-t-xl transition-all"
                                />
                                <span className="text-[11px] text-slate-400 mt-2 font-medium">
                                  {item.day}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>

                  {/* 24-Hour Interactive Recharts Trend */}
                  <WeatherChart
                    hourlyItems={weatherData.hourly}
                    hourlyData={weatherData.raw_hourly}
                    unit={unit}
                  />

                  {/* 30-Day Historical Climate Trend (uses backend /history endpoint) */}
                  <HistoryChart key={weatherData.city} cityName={weatherData.city} unit={unit} />
                </>
              ) : (
                <div className="bg-[#0d1424]/75 border border-white/10 rounded-3xl p-8 text-center">
                  <BarChart2 className="w-10 h-10 text-slate-500 mx-auto mb-3" />
                  <p className="text-sm text-slate-300 font-medium">No city selected yet</p>
                  <p className="text-xs text-slate-400 mt-1 mb-4">
                    Search for a city on the Weather tab to view forecasts and climate trends.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab("Weather")}
                    className="px-4 py-2 rounded-xl bg-sky-500/20 border border-sky-400/30 text-sky-300 text-xs font-medium cursor-pointer"
                  >
                    Go to Weather
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ─── LOCATIONS TAB ─── */}
          {activeTab === "Locations" && (
            <div className="space-y-5 max-w-4xl mx-auto">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <h2 className="text-lg font-semibold text-white">Saved Locations</h2>
                <form onSubmit={handleAddLocation} className="flex gap-2">
                  <input
                    type="text"
                    value={newCityInput}
                    onChange={(e) => setNewCityInput(e.target.value)}
                    placeholder="Add a city..."
                    className="bg-white/5 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sky-500/20 border border-sky-400/30 text-sky-300 text-xs font-medium hover:bg-sky-500/30 transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </form>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {savedLocations.map((c) => {
                  const isCurrent = weatherData?.city?.toLowerCase() === c.toLowerCase();
                  return (
                    <div
                      key={c}
                      onClick={() => {
                        setSearchInput("");
                        void fetchWeather(c);
                      }}
                      className={`cursor-pointer border rounded-2xl p-4 transition group flex flex-col justify-between ${
                        isCurrent
                          ? "bg-sky-500/10 border-sky-400/30"
                          : "bg-[#0d1424]/75 hover:bg-[#1a253d] border-white/10"
                      }`}
                    >
                      <div className="flex justify-between items-center gap-2">
                        <span className="font-semibold text-sm group-hover:text-sky-400 transition truncate">
                          {c}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveLocation(c);
                            }}
                            className="p-1 text-slate-500 hover:text-rose-400 transition cursor-pointer"
                            title={`Remove ${c}`}
                            aria-label={`Remove ${c}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                          <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
                        </div>
                      </div>
                      <span className="text-xs text-slate-400 mt-2 block">
                        {isCurrent && weatherData
                          ? `${weatherData.icon} ${formatTemp(weatherData.temperature, unit)} • ${weatherData.condition}`
                          : "Click to view weather →"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ─── MAPS TAB ─── */}
          {activeTab === "Maps" && (
            <div className="space-y-4 max-w-5xl mx-auto">
              <div className="bg-[#0d1424]/75 border border-white/10 rounded-3xl p-6 backdrop-blur-2xl shadow-xl">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                      <Compass className="w-5 h-5 text-sky-400" /> Interactive Radar & Location Map
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Live map tiles & RainViewer overlay for {weatherData?.city || "Selected Location"}
                    </p>
                  </div>
                </div>
                <div className="h-[480px] rounded-2xl overflow-hidden border border-white/10">
                  <WeatherMap
                    location={{
                      lat: weatherData?.lat ?? 12.9716,
                      lon: weatherData?.lon ?? 77.5946,
                      name: weatherData?.city || "Bengaluru",
                      country: weatherData?.country || "India",
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* ─── ALERTS TAB ─── */}
          {activeTab === "Alerts" && (
            <div className="space-y-5 max-w-4xl mx-auto">
              <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                <Bell className="w-5 h-5 text-amber-400" /> Active Weather & Health Advisories
                {weatherData?.city ? (
                  <span className="text-xs font-normal text-slate-400 ml-1">
                    — {weatherData.city}
                  </span>
                ) : null}
              </h2>

              {activeAlerts.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {activeAlerts.map((alert, idx) => (
                    <div
                      key={`${alert.category}-${idx}`}
                      className={`p-4 rounded-2xl border ${severityClasses(alert.level)}`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {alert.category}
                        </span>
                        <span
                          className={`text-xs font-bold px-2 py-0.5 rounded-full border ${severityBadgeClasses(
                            alert.level
                          )}`}
                        >
                          {alert.badge}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-white mb-1">{alert.title}</p>
                      <p className="text-xs text-slate-300 leading-relaxed">{alert.message}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-white">No Active Weather Alerts</p>
                    <p className="text-xs text-slate-300 mt-1">
                      {weatherData
                        ? `Current conditions in ${weatherData.city} are within normal safety thresholds.`
                        : "Search for a city to evaluate live precipitation, wind, AQI, and UV alerts."}
                    </p>
                  </div>
                </div>
              )}

              {weatherData && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  <div className="p-4 rounded-2xl bg-[#0d1424]/75 border border-white/10">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                        Air Quality Summary
                      </span>
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded-full border ${severityBadgeClasses(
                          weatherData.aqi === null
                            ? "low"
                            : weatherData.aqi > 150
                            ? "high"
                            : weatherData.aqi > 50
                            ? "moderate"
                            : "low"
                        )}`}
                      >
                        {weatherData.aqi !== null ? `AQI ${weatherData.aqi}` : "N/A"}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-white mb-1">
                      {weatherData.aqi_label} Air Quality
                    </p>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {getAqiAdvisory(weatherData.aqi)}
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#0d1424]/75 border border-white/10">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                        UV Radiation Summary
                      </span>
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded-full border ${severityBadgeClasses(
                          weatherData.uv_index > 7
                            ? "high"
                            : weatherData.uv_index > 2
                            ? "moderate"
                            : "low"
                        )}`}
                      >
                        UV {weatherData.uv_index}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-white mb-1">
                      {weatherData.uv_label} Sun Exposure
                    </p>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {getUvAdvisory(weatherData.uv_index)}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ─── SETTINGS TAB ─── */}
          {activeTab === "Settings" && (
            <div className="space-y-4 max-w-2xl mx-auto">
              <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                <Settings className="w-5 h-5 text-sky-400" /> Dashboard Preferences
              </h2>
              <div className="bg-[#0d1424]/75 border border-white/10 rounded-3xl p-6 backdrop-blur-2xl space-y-4 shadow-xl">
                <div className="flex justify-between items-center py-2 border-b border-white/5">
                  <div>
                    <p className="text-sm font-medium text-white">Temperature Unit</p>
                    <p className="text-xs text-slate-400">
                      Switch between Celsius (°C) and Fahrenheit (°F)
                    </p>
                  </div>
                  <div className="flex bg-white/5 border border-white/10 rounded-full p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => handleSetUnit("C")}
                      className={`px-3 py-1 rounded-full cursor-pointer transition ${
                        unit === "C" ? "bg-sky-500 text-white" : "text-slate-400"
                      }`}
                    >
                      °C
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetUnit("F")}
                      className={`px-3 py-1 rounded-full cursor-pointer transition ${
                        unit === "F" ? "bg-sky-500 text-white" : "text-slate-400"
                      }`}
                    >
                      °F
                    </button>
                  </div>
                </div>

                <div className="flex justify-between items-center py-2 border-b border-white/5">
                  <div>
                    <p className="text-sm font-medium text-white">Backend API Server</p>
                    <p className="text-xs text-slate-400">{API_BASE_URL}</p>
                  </div>
                  <span
                    className={`text-xs font-mono ${
                      !backendStatus.checked
                        ? "text-slate-400"
                        : backendStatus.online
                        ? "text-emerald-400"
                        : "text-amber-400"
                    }`}
                  >
                    {!backendStatus.checked
                      ? "Checking..."
                      : backendStatus.online
                      ? "Connected"
                      : "Offline (Direct Mode)"}
                  </span>
                </div>

                <div className="flex justify-between items-center py-2 border-b border-white/5">
                  <div>
                    <p className="text-sm font-medium text-white">AI Assistant Model</p>
                    <p className="text-xs text-slate-400">Groq Llama 3.3 70B Fast Inference</p>
                  </div>
                  <span
                    className={`text-xs font-mono ${
                      backendStatus.online && backendStatus.groq
                        ? "text-sky-400"
                        : "text-amber-400"
                    }`}
                  >
                    {backendStatus.online && backendStatus.groq ? "Active" : "Local Fallback"}
                  </span>
                </div>

                <div className="flex justify-between items-center py-2">
                  <div>
                    <p className="text-sm font-medium text-white">Cached Weather Data</p>
                    <p className="text-xs text-slate-400">
                      Clear locally stored city snapshots and force a fresh fetch
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearCache}
                    className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-200 transition cursor-pointer"
                  >
                    Refresh Cache
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ─── MAIN WEATHER DASHBOARD ─── */}
          {weatherData && activeTab === "Weather" && (
            <div className="grid grid-cols-12 gap-6 items-start">
              {/* Left Column (8 cols): Single Seamless Unified Cockpit Canvas */}
              <section className="col-span-12 lg:col-span-8">
                {(() => {
                  const theme = getTimeOfDayTheme(
                    weatherData.sunrise,
                    weatherData.sunset,
                    weatherData.time,
                    weatherData.local_hour
                  );

                  return (
                    <div className="relative overflow-hidden rounded-3xl bg-[#0d1424]/75 border border-white/10 shadow-2xl backdrop-blur-2xl">
                      {/* Scenic Atmospheric Backdrop */}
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
                        <div
                          className={`absolute inset-0 bg-gradient-to-tr ${theme.glow} mix-blend-screen opacity-70`}
                        />
                        <div className="absolute inset-0 bg-gradient-to-r from-[#090d16] via-[#090d16]/75 to-transparent" />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#0d1424] via-[#0d1424]/70 to-transparent" />
                      </div>

                      {/* Unified Content Stream */}
                      <div className="relative z-10 p-6 md:p-8 flex flex-col space-y-6">
                        {/* ─── HERO WEATHER TELEMETRY ─── */}
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setActiveTab("Locations")}
                              className="inline-flex items-center space-x-2 text-sm font-semibold text-slate-100 cursor-pointer hover:text-sky-400 transition"
                            >
                              <MapPin className="w-4 h-4 text-sky-400 shrink-0" />
                              <span>
                                {weatherData.city}
                                {weatherData.country ? `, ${weatherData.country}` : ""}
                              </span>
                              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                            </button>
                            <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-white/10 text-slate-300 border border-white/10 backdrop-blur-md">
                              {theme.label}
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 font-medium mt-1 tracking-wide">
                            {weatherData.time}
                          </p>

                          <div className="my-6 flex flex-wrap items-center gap-5">
                            <div className="relative shrink-0 flex items-center justify-center select-none">
                              <div className="absolute -top-1 -right-1 w-12 h-12 rounded-full bg-amber-400/50 blur-lg pointer-events-none" />
                              <div className="w-16 h-16 rounded-2xl flex items-center justify-center text-5xl filter drop-shadow-[0_6px_16px_rgba(0,0,0,0.5)]">
                                {weatherData.icon}
                              </div>
                            </div>

                            <div className="text-6xl md:text-7xl font-light tracking-tight text-white font-sans">
                              {formatTemp(weatherData.temperature, unit)}
                            </div>

                            <div className="flex flex-col justify-center">
                              <h3 className="text-xl font-semibold text-white tracking-tight">
                                {weatherData.condition}
                              </h3>
                              <p className="text-xs text-slate-300 font-medium mt-0.5">
                                Feels like {formatTemp(weatherData.apparent_temperature, unit, false)}
                              </p>
                            </div>
                          </div>

                          {/* 5-Column Metrics Strip */}
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 pt-5 border-t border-white/[0.08] text-xs">
                            <div className="flex items-center space-x-2.5">
                              <Droplets className="w-4 h-4 text-sky-400 shrink-0" />
                              <div>
                                <p className="text-[10px] text-slate-400 uppercase font-medium tracking-wider">
                                  Humidity
                                </p>
                                <p className="font-semibold text-slate-100 mt-0.5">
                                  {weatherData.humidity}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center space-x-2.5">
                              <Wind className="w-4 h-4 text-sky-400 shrink-0" />
                              <div>
                                <p className="text-[10px] text-slate-400 uppercase font-medium tracking-wider">
                                  Wind
                                </p>
                                <p className="font-semibold text-slate-100 mt-0.5">
                                  {weatherData.wind}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center space-x-2.5">
                              <Gauge className="w-4 h-4 text-sky-400 shrink-0" />
                              <div>
                                <p className="text-[10px] text-slate-400 uppercase font-medium tracking-wider">
                                  Pressure
                                </p>
                                <p className="font-semibold text-slate-100 mt-0.5">
                                  {weatherData.pressure}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center space-x-2.5">
                              <Eye className="w-4 h-4 text-sky-400 shrink-0" />
                              <div>
                                <p className="text-[10px] text-slate-400 uppercase font-medium tracking-wider">
                                  Visibility
                                </p>
                                <p className="font-semibold text-slate-100 mt-0.5">
                                  {weatherData.visibility}
                                </p>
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

                        {/* ─── HOURLY FORECAST ─── */}
                        <div className="pt-6 border-t border-white/[0.08]">
                          <div className="flex items-center justify-between mb-4">
                            <span className="text-xs font-semibold text-slate-200 tracking-wide flex items-center gap-1.5">
                              🕒 Hourly Forecast
                            </span>
                            {(weatherData.hourly || []).length > 12 && (
                              <button
                                type="button"
                                onClick={() => setShowFullHourly((prev) => !prev)}
                                className="text-xs text-slate-400 hover:text-white flex items-center transition cursor-pointer"
                              >
                                {showFullHourly ? "Show 12 Hours" : "Next 24 Hours"}
                                <ChevronRight
                                  className={`w-3.5 h-3.5 ml-0.5 transition-transform ${
                                    showFullHourly ? "rotate-90" : ""
                                  }`}
                                />
                              </button>
                            )}
                          </div>
                          <div className="flex items-center justify-between overflow-x-auto gap-2 py-1 scrollbar-none">
                            {displayedHourly.map((item, idx) => (
                              <div
                                key={`${item.time}-${idx}`}
                                className={`flex flex-col items-center min-w-[54px] p-2.5 rounded-2xl transition-all space-y-2 text-xs shrink-0 ${
                                  idx === 0 ? "bg-white/[0.08]" : "hover:bg-white/[0.06]"
                                }`}
                              >
                                <span className="text-[11px] text-slate-400 font-medium whitespace-nowrap">
                                  {item.time}
                                </span>
                                <span className="text-xl select-none">{item.icon}</span>
                                {item.rain ? (
                                  <span className="text-[10px] text-sky-400 font-semibold whitespace-nowrap">
                                    💧 {item.rain}
                                  </span>
                                ) : (
                                  <span className="h-4" />
                                )}
                                <span className="font-semibold text-slate-200">
                                  {formatTemp(item.temp_c, unit, false)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* ─── 7-DAY FORECAST ─── */}
                        <div className="pt-6 border-t border-white/[0.08]">
                          <div className="flex items-center justify-between mb-4">
                            <span className="text-xs font-semibold text-slate-200 tracking-wide flex items-center gap-1.5">
                              📅 7-Day Forecast
                            </span>
                            <button
                              type="button"
                              onClick={() => setActiveTab("Insights")}
                              className="text-xs text-slate-400 hover:text-white flex items-center transition cursor-pointer"
                            >
                              See More <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                            </button>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
                            {(weatherData.forecast || []).map((day, idx) => (
                              <div
                                key={`${day.day}-${idx}`}
                                className={`flex flex-col items-center p-3 rounded-2xl transition-all ${
                                  day.active
                                    ? "bg-white/[0.12] border border-white/20 shadow-lg"
                                    : "bg-white/[0.03] border border-white/[0.05] hover:bg-white/[0.08]"
                                }`}
                              >
                                <span className="text-xs font-semibold text-slate-200">{day.day}</span>
                                {day.sub ? (
                                  <span className="text-[10px] text-sky-400 font-medium">{day.sub}</span>
                                ) : (
                                  <span className="h-3.5" />
                                )}
                                <span className="text-2xl my-2 select-none">{day.icon}</span>
                                {day.rain ? (
                                  <span className="text-[10px] text-sky-400 mb-1 font-semibold">
                                    💧 {day.rain}
                                  </span>
                                ) : (
                                  <span className="h-4 mb-1" />
                                )}
                                <span className="text-xs font-medium text-slate-200 whitespace-nowrap">
                                  {formatTemp(day.max_c, unit, false)}{" "}
                                  <span className="text-slate-400">
                                    {formatTemp(day.min_c, unit, false)}
                                  </span>
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* ─── WEATHERGPT AI BRIEFING ─── */}
                        <div className="pt-6 border-t border-white/[0.08]">
                          <div className="p-4 rounded-2xl bg-sky-500/[0.08] border border-sky-400/20 backdrop-blur-md relative overflow-hidden">
                            <div className="flex items-center justify-between mb-2">
                              <div className="flex items-center space-x-2 text-xs font-semibold text-sky-400">
                                <Sparkles className="w-4 h-4 animate-pulse" />
                                <span>WeatherGPT AI Briefing</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setIsChatOpen(true)}
                                className="text-[11px] text-sky-300 hover:text-white transition cursor-pointer"
                              >
                                Ask follow-up →
                              </button>
                            </div>
                            {aiLoading ? (
                              <div className="flex items-center space-x-2 text-xs text-slate-400 py-1">
                                <div className="w-3.5 h-3.5 border-2 border-sky-400 border-t-transparent rounded-full animate-spin" />
                                <span>Synthesizing meteorological briefing...</span>
                              </div>
                            ) : (
                              <p className="text-xs leading-relaxed text-slate-300">
                                {aiSummary || buildSmartBriefing(weatherData, unit)}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </section>

              {/* Right Column (4 cols) */}
              <section className="col-span-12 lg:col-span-4 flex flex-col space-y-4">
                <RainMap
                  lat={weatherData.lat}
                  lon={weatherData.lon}
                  cityName={weatherData.city}
                  onExpand={() => setActiveTab("Maps")}
                />

                {/* Sun & Moon */}
                {(() => {
                  const { daylight, progress, isDay } = getSunPosition(
                    weatherData.sunrise,
                    weatherData.sunset,
                    weatherData.time
                  );
                  const moon = getMoonPhase();
                  const angle = Math.PI - progress * Math.PI;
                  const sunX = 100 + 70 * Math.cos(angle);
                  const sunY = 85 - 70 * Math.sin(angle);

                  return (
                    <div className="bg-[#0d1424]/75 border border-white/10 rounded-3xl p-5 backdrop-blur-2xl shadow-xl transition-all">
                      <div className="flex items-center justify-between text-xs text-slate-300 font-medium mb-1">
                        <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                          <span className="w-2 h-2 rounded-full bg-amber-400" /> Sun & Moon
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {isDay ? "Daytime" : "Nighttime"}
                        </span>
                      </div>

                      <div className="relative h-28 w-full flex items-center justify-center overflow-hidden">
                        <svg viewBox="0 0 200 95" className="w-full h-full overflow-visible">
                          <defs>
                            <linearGradient id="arcGlow" x1="0%" y1="0%" x2="100%" y2="0%">
                              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.2" />
                              <stop offset="50%" stopColor="#fbbf24" stopOpacity="0.85" />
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
                            opacity={isDay ? 1 : 0.35}
                          />
                          <g transform={`translate(${sunX}, ${sunY})`}>
                            <circle
                              r="7"
                              fill={isDay ? "#fbbf24" : "#94a3b8"}
                              className={
                                isDay ? "drop-shadow-[0_0_8px_#fbbf24]" : "drop-shadow-[0_0_6px_#64748b]"
                              }
                            />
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
                          <span className="text-base select-none">{moon.icon}</span>
                          <span className="text-[11px] font-medium">
                            {moon.name} ({moon.illum}% illuminated)
                          </span>
                        </div>
                        <Info className="w-3.5 h-3.5 text-slate-500" />
                      </div>
                    </div>
                  );
                })()}

                {/* Air Quality */}
                <div className="bg-[#0d1424]/75 border border-white/10 rounded-3xl p-5 backdrop-blur-2xl shadow-xl transition-all">
                  <div className="flex justify-between items-center text-xs text-slate-300 mb-2.5">
                    <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                      🍃 Air Quality
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab("Alerts")}
                      className="text-[10px] text-slate-400 hover:text-white flex items-center gap-0.5 cursor-pointer"
                    >
                      Details <ChevronRight className="w-3 h-3" />
                    </button>
                  </div>
                  {(() => {
                    const aqiVal = weatherData.aqi;
                    const hasAqi = aqiVal !== null && aqiVal !== undefined;
                    return (
                      <>
                        <div
                          className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                            !hasAqi
                              ? "bg-slate-500/20 text-slate-300 border-slate-500/30"
                              : aqiVal <= 50
                              ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30"
                              : aqiVal <= 100
                              ? "bg-amber-500/20 text-amber-400 border-amber-500/30"
                              : "bg-rose-500/20 text-rose-400 border-rose-500/30"
                          }`}
                        >
                          {hasAqi ? `${weatherData.aqi_label} • ${aqiVal} AQI` : "Unavailable"}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-2 mb-3.5 leading-relaxed">
                          {getAqiAdvisory(aqiVal)}
                        </p>
                        <div className="relative w-full py-1">
                          <div className="h-1.5 w-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-400 via-orange-500 to-purple-600" />
                          {hasAqi && (
                            <div
                              style={{ left: `${Math.min(97, Math.max(3, (aqiVal / 300) * 100))}%` }}
                              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-[#121a2b] shadow-[0_0_6px_rgba(255,255,255,0.8)] pointer-events-none"
                            />
                          )}
                        </div>
                      </>
                    );
                  })()}
                </div>

                {/* UV Index */}
                <div className="bg-[#0d1424]/75 border border-white/10 rounded-3xl p-5 backdrop-blur-2xl shadow-xl transition-all">
                  <div className="flex justify-between items-center text-xs text-slate-300 mb-2.5">
                    <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                      ☀️ UV Index
                    </span>
                    <span className="text-[10px] text-slate-400">Scale 0–12+</span>
                  </div>
                  {(() => {
                    const uvVal = typeof weatherData.uv_index === "number" ? weatherData.uv_index : 0;
                    return (
                      <>
                        <div
                          className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                            uvVal <= 2
                              ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30"
                              : uvVal <= 5
                              ? "bg-amber-500/20 text-amber-400 border-amber-500/30"
                              : uvVal <= 7
                              ? "bg-orange-500/20 text-orange-400 border-orange-500/30"
                              : "bg-rose-500/20 text-rose-400 border-rose-500/30"
                          }`}
                        >
                          {uvVal} • {weatherData.uv_label}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-2 mb-3.5 leading-relaxed">
                          {getUvAdvisory(uvVal)}
                        </p>
                        <div className="relative w-full py-1">
                          <div className="h-1.5 w-full rounded-full bg-gradient-to-r from-emerald-400 via-yellow-400 via-orange-400 to-rose-600" />
                          <div
                            style={{ left: `${Math.min(97, Math.max(3, (uvVal / 12) * 100))}%` }}
                            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-[#121a2b] shadow-[0_0_6px_rgba(255,255,255,0.8)] pointer-events-none"
                          />
                        </div>
                      </>
                    );
                  })()}
                </div>
              </section>
            </div>
          )}
        </main>

        {/* ─── MOBILE BOTTOM NAVIGATION ─── */}
        <nav className="md:hidden flex items-center justify-around border-t border-white/10 bg-[#0d1424]/95 backdrop-blur-xl py-2 px-1 shrink-0">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.name;
            return (
              <button
                key={item.name}
                type="button"
                onClick={() => setActiveTab(item.name)}
                className={`relative flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg text-[10px] font-medium cursor-pointer ${
                  isActive ? "text-sky-400" : "text-slate-400"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.name}</span>
                {item.badge && (
                  <span className="absolute -top-0.5 right-0.5 bg-amber-500 text-black text-[9px] font-bold px-1 rounded-full leading-tight">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* ─── CHATBOT SLIDE-OUT MODAL DRAWER ─── */}
      {isChatOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm animate-fadeIn"
          onClick={() => setIsChatOpen(false)}
        >
          <div
            className="w-full max-w-md h-full bg-[#0d1424] border-l border-white/10 p-5 flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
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
                type="button"
                onClick={() => setIsChatOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                aria-label="Close chat"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-3.5 pr-1">
              {messages.map((m, i) => (
                <div
                  key={i}
                  className={`flex gap-2.5 ${m.role === "user" ? "justify-end" : "justify-start"}`}
                >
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
                    <span className="w-1.5 h-1.5 bg-sky-400 rounded-full animate-bounce" />
                    <span className="w-1.5 h-1.5 bg-sky-400 rounded-full animate-bounce [animation-delay:0.2s]" />
                    <span className="w-1.5 h-1.5 bg-sky-400 rounded-full animate-bounce [animation-delay:0.4s]" />
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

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
                aria-label="Send message"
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
