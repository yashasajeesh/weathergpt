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
  Moon,
  Navigation,
  ChevronRight,
  ChevronDown,
  MessageSquare,
  Sparkles,
  X,
  Send,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Sunrise,
  Sunset,
  Leaf,
  ArrowUpRight,
  Languages,
  Layers,
} from "lucide-react";
import RainMap from "./RainMap";
import WeatherMap from "./WeatherMap";
import WeatherChart from "./WeatherChart";
import HistoryChart from "./HistoryChart";
import HourlyForecastStrip from "./HourlyForecastStrip";
import LocationsView from "./LocationsView";
import AdvisoriesView from "./AdvisoriesView";
import { WeatherIcon, MoonPhaseGlyph } from "./WeatherIcon";
import { selectHeroScene, windDirectionDegrees, buildHeroBadgeLabel } from "./heroScenes";
import { API_BASE_URL } from "./config";
import {
  getSunPosition,
  getMoonPhase,
  getAqiAdvisory,
  getUvAdvisory,
  getTimeOfDayTheme,
} from "./sunMoonUtils";

const LANGUAGE_OPTIONS = [
  { id: "English", short: "EN", label: "English" },
  { id: "ಕನ್ನಡ", short: "ಕನ್ನಡ", label: "Kannada" },
  { id: "हिंदी", short: "हिंदी", label: "Hindi" },
];

const DEFAULT_LOCATIONS = ["London", "New York", "Tokyo", "Bengaluru", "Dubai", "Sydney"];
const COMPASS_DIRS = [
  "N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
  "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW",
];

function degreesToCompass(deg) {
  if (deg === null || deg === undefined || Number.isNaN(Number(deg))) return "";
  return COMPASS_DIRS[Math.floor((Number(deg) + 11.25) / 22.5) % 16];
}

function getWmoCondition(code, isDay = 1) {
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
    56: "Freezing Drizzle",
    57: "Dense Freezing Drizzle",
    61: "Slight Rain",
    63: "Moderate Rain",
    65: "Heavy Rain",
    66: "Freezing Rain",
    67: "Heavy Freezing Rain",
    71: "Slight Snow",
    73: "Moderate Snow",
    75: "Heavy Snow",
    77: "Snow Grains",
    80: "Light Showers",
    81: "Rain Showers",
    82: "Heavy Showers",
    85: "Snow Showers",
    86: "Heavy Snow Showers",
    95: "Thunderstorm",
    96: "Thunderstorm with Hail",
    99: "Severe Hailstorm",
  };
  return map[code] || "Partly Cloudy";
}

function conditionFromEmojiOrText(conditionText, emoji = "") {
  if (conditionText) return conditionText;
  const map = {
    "☀️": "Clear Sky",
    "🌙": "Clear Night",
    "🌤️": "Mainly Clear",
    "⛅": "Partly Cloudy",
    "☁️": "Overcast",
    "🌫️": "Fog",
    "🌦️": "Drizzle",
    "🌧️": "Rain",
    "🌨️": "Snow",
    "❄️": "Snow",
    "⛈️": "Thunderstorm",
  };
  return map[emoji] || "Partly Cloudy";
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
    display: `${datePart} · ${h12}:${minute} ${period}`,
    hour: h24,
  };
}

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
  const condition = data.condition || getWmoCondition(rawCurr.weather_code, isDay);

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
        condition: conditionFromEmojiOrText(item.condition, item.icon),
        is_day: item.is_day ?? isDay,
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
        condition: conditionFromEmojiOrText(day.condition, day.icon),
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
    condition,
    is_day: isDay,
    time: (data.time || parsedTime?.display || "Updated").replace("•", "·"),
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

function buildSmartChatReply(wData, query, unit) {
  const q = (query || "").trim().toLowerCase();
  const city = wData?.city || "your location";
  const cond = (wData?.condition || "mixed conditions").toLowerCase();
  const temp = wData?.temperature;
  const feels = wData?.apparent_temperature;
  const maxRain = Math.max(0, ...(wData?.hourly || []).slice(0, 12).map((h) => h.rain_prob || 0));

  if (/^(hi+|hello+|hey+|yo|hola|namaste|good\s+(morning|afternoon|evening))[!.?]*$/.test(q)) {
    const tStr = temp != null ? ` It's ${formatTemp(temp, unit)} and ${cond} in ${city}.` : "";
    return `Hey! I'm WeatherGPT.${tStr} Ask about outfits, rain chances, air quality, UV, wind, or tomorrow's forecast.`;
  }
  if (/\b(thanks|thank you|thx|cheers)\b/.test(q)) {
    return `You're welcome! Let me know if you need anything else for ${city}.`;
  }
  if (/^(bye|goodbye|see ya|later)[!.?]*$/.test(q)) {
    return "Take care and stay safe out there!";
  }
  if (/\b(wear|outfit|cloth|jacket|coat|dress|shirt|sweater|hoodie)\b/.test(q)) {
    const tStr = formatTemp(temp, unit);
    const fStr = formatTemp(feels, unit);
    let pick = "Comfortable everyday layers work well today.";
    if (temp >= 32) pick = "Go with light, breathable cotton or linen and carry water.";
    else if (temp >= 24) pick = "Light, breathable clothing fits well — a t-shirt and light pants.";
    else if (temp >= 16) pick = "Wear a light shirt with a thin jacket or overshirt for the breeze.";
    else if (temp >= 8) pick = "A sweater or medium jacket over a base layer will keep you warm.";
    else if (temp != null) pick = "Bundle up with a warm coat, layered knitwear, and gloves.";
    const rainNote = maxRain >= 40 ? ` Pack an umbrella too — rain chance reaches ${maxRain}% in the next 12 hours.` : "";
    return `It's ${tStr} in ${city} (feels like ${fStr}) and ${cond}. ${pick}${rainNote}`;
  }
  if (/\b(rain|umbrella|shower|drizzle|wet|storm|precip)\b/.test(q)) {
    if (maxRain >= 70) return `High chance of rain in ${city} — peaks at ${maxRain}% over the next 12 hours. Bring an umbrella or rain jacket.`;
    if (maxRain >= 35) return `Moderate rain chance in ${city} (up to ${maxRain}% over the next 12 hours). Keep a compact umbrella handy.`;
    return `Rain looks unlikely in ${city} over the next 12 hours (peak chance ${maxRain}%, currently ${cond}).`;
  }
  if (/\b(aqi|air|pollut|mask|run|jog|exercise|workout|outdoor|breath)\b/.test(q)) {
    if (wData?.aqi == null) return `Air quality telemetry is unavailable for ${city} right now.`;
    return `Air quality in ${city} is ${wData.aqi} AQI (${wData.aqi_label}). ${getAqiAdvisory(wData.aqi)}`;
  }
  if (/\b(uv|sunscreen|spf|sunburn|tan)\b/.test(q)) {
    return `UV index in ${city} is ${wData?.uv_index ?? 0} (${wData?.uv_label || "Low"}). ${getUvAdvisory(wData?.uv_index ?? 0)}`;
  }
  if (/\b(wind|breeze|gust|windy)\b/.test(q)) {
    return `Winds in ${city} are currently ${wData?.wind || "--"} with ${cond} skies at ${formatTemp(temp, unit)}.`;
  }
  if (/\b(sunrise|sunset|sun\s+time|daylight|dark)\b/.test(q)) {
    return `In ${city} today, sunrise is ${wData?.sunrise || "--"} and sunset is ${wData?.sunset || "--"}.`;
  }
  if (/\b(tomorrow|week|7-day|forecast|next\s+days)\b/.test(q) && (wData?.forecast || []).length > 1) {
    const tmrw = wData.forecast[1];
    const rainNote = tmrw.rain ? ` with a ${tmrw.rain} rain chance` : "";
    return `Tomorrow (${tmrw.day}) in ${city}: ${(tmrw.condition || "mixed").toLowerCase()}, high ${formatTemp(tmrw.max_c, unit)} and low ${formatTemp(tmrw.min_c, unit)}${rainNote}.`;
  }
  return buildSmartBriefing(wData, unit);
}

function buildSmartBriefing(wData, unit, language = "English") {
  if (!wData) return "";
  const tempText = formatTemp(wData.temperature, unit);
  const feelsText = formatTemp(wData.apparent_temperature, unit);
  const cond = wData.condition || "Clear";
  const condLower = cond.toLowerCase();
  const hourly = (wData.hourly || []).slice(0, 12);
  const nextTemps = hourly.map((h) => h.temp_c).filter((v) => Number.isFinite(Number(v))).map(Number);
  const highNext = nextTemps.length ? Math.max(...nextTemps) : wData.temperature;
  const lowNext = nextTemps.length ? Math.min(...nextTemps) : wData.temperature;
  const maxRain = Math.max(0, ...hourly.map((h) => h.rain_prob || 0));

  if (language === "ಕನ್ನಡ") {
    const parts = [
      `${wData.city} ನಲ್ಲಿ ಸದ್ಯ ${tempText} (${feelsText} ಅನುಭವ) ಮತ್ತು ${cond} ಹವಾಮಾನವಿದೆ.`,
      `ಉಳಿದ ದಿನದಲ್ಲಿ ತಾಪಮಾನ ${formatTemp(lowNext, unit)} ಯಿಂದ ${formatTemp(highNext, unit)} ನಡುವೆ ಇರಲಿದೆ.`,
      `ತೇವಾಂಶ ${wData.humidity} ಮತ್ತು ಗಾಳಿ ${wData.wind} ವೇಗದಲ್ಲಿ ಬೀಸುತ್ತಿದೆ.`,
    ];
    if (maxRain >= 40) {
      parts.push(`ಮುಂದಿನ 12 ಗಂಟೆಗಳಲ್ಲಿ ಮಳೆ ಸಾಧ್ಯತೆ ${maxRain}% — ಛತ್ರಿ ತೆಗೆದುಕೊಂಡು ಹೋಗಿ.`);
    } else {
      parts.push("ಸದ್ಯಕ್ಕೆ ಭಾರಿ ಮಳೆಯ ಸಾಧ್ಯತೆ ಕಡಿಮೆ.");
    }
    if (wData.aqi !== null && wData.aqi > 100) {
      parts.push(`ಗಾಳಿಯ ಗುಣಮಟ್ಟ ${wData.aqi} AQI — ಹೊರಗೆ ಹೆಚ್ಚು ಶ್ರಮದ ಕೆಲಸ ತಪ್ಪಿಸಿ.`);
    } else if (wData.uv_index >= 6) {
      parts.push(`UV ಸೂಚ್ಯಂಕ ${wData.uv_index} — ಸನ್‌ಸ್ಕ್ರೀನ್ ಬಳಸಿ.`);
    } else if (wData.temperature >= 32) {
      parts.push("ಹಗುರವಾದ ಬಟ್ಟೆ ಧರಿಸಿ ಮತ್ತು ಹೆಚ್ಚು ನೀರು ಕುಡಿಯಿರಿ.");
    } else if (wData.temperature <= 15) {
      parts.push("ಬೆಚ್ಚಗಿನ ಜಾಕೆಟ್ ಅಥವಾ ಪದರಗಳ ಬಟ್ಟೆ ಧರಿಸಿ.");
    } else {
      parts.push("ದಿನನಿತ್ಯದ ಓಡಾಟಕ್ಕೆ ಆರಾಮದಾಯಕ ಬಟ್ಟೆ ಸೂಕ್ತ.");
    }
    return parts.join(" ");
  }

  if (language === "हिंदी") {
    const parts = [
      `${wData.city} में अभी तापमान ${tempText} (महसूस ${feelsText}) और मौसम ${cond} है।`,
      `शेष दिन तापमान ${formatTemp(lowNext, unit)} से ${formatTemp(highNext, unit)} के बीच रहने की उम्मीद है।`,
      `नमी ${wData.humidity} और हवा की गति ${wData.wind} है।`,
    ];
    if (maxRain >= 40) {
      parts.push(`अगले 12 घंटों में बारिश की संभावना ${maxRain}% तक है — छाता साथ रखें।`);
    } else {
      parts.push("फ़िलहाल भारी बारिश की संभावना कम है।");
    }
    if (wData.aqi !== null && wData.aqi > 100) {
      parts.push(`वायु गुणवत्ता ${wData.aqi} AQI है — बाहर ज़्यादा भारी व्यायाम से बचें।`);
    } else if (wData.uv_index >= 6) {
      parts.push(`UV इंडेक्स ${wData.uv_index} है — धूप में SPF 30+ सनस्क्रीन लगाएं।`);
    } else if (wData.temperature >= 32) {
      parts.push("हल्के सूती कपड़े पहनें और खूब पानी पिएं।");
    } else if (wData.temperature <= 15) {
      parts.push("बाहर निकलते समय हल्की या गर्म जैकेट पहनें।");
    } else {
      parts.push("आज के लिए आरामदायक हल्के कपड़े उपयुक्त रहेंगे।");
    }
    return parts.join(" ");
  }

  const parts = [
    `${wData.city} is currently ${condLower} at ${tempText} (feels like ${feelsText}) with ${wData.humidity} humidity and ${wData.wind} winds.`,
  ];
  if (highNext !== lowNext) {
    parts.push(`Expect ${formatTemp(lowNext, unit)} to ${formatTemp(highNext, unit)} over the rest of the day.`);
  }
  if (maxRain >= 40) {
    parts.push(`Rain chance peaks near ${maxRain}% — keep an umbrella handy.`);
  } else {
    parts.push(`Rain chances remain low (${maxRain}% peak).`);
  }
  if (wData.aqi !== null && wData.aqi > 100) {
    parts.push(`AQI is ${wData.aqi}; limit strenuous outdoor activity.`);
  } else if (wData.uv_index >= 6) {
    parts.push(`UV is ${wData.uv_index} — apply SPF 30+ sunscreen midday.`);
  } else if (wData.temperature >= 33) {
    parts.push("Breathable fabrics and extra hydration recommended.");
  } else if (wData.temperature <= 15) {
    parts.push("A light jacket is advisable, especially after dusk.");
  } else {
    parts.push("Light, comfortable clothing suits today's conditions.");
  }
  return parts.join(" ");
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
      title: "Heavy rain likely",
      message: `Rain probability reaches ${maxRain12h}% over the next 12 hours. Plan accordingly.`,
    });
  } else if (maxRain12h >= 40) {
    list.push({
      level: "moderate",
      category: "Precipitation",
      badge: `${maxRain12h}%`,
      title: "Rain expected",
      message: `Rain probability peaks at ${maxRain12h}% over the next 12 hours.`,
    });
  }

  const windNum = Number.parseFloat(weatherData.wind);
  if (Number.isFinite(windNum) && windNum >= 40) {
    list.push({
      level: "high",
      category: "Wind",
      badge: weatherData.wind,
      title: "Strong wind advisory",
      message: `Sustained winds near ${weatherData.wind}. Exercise caution outdoors.`,
    });
  }

  if (weatherData.temperature >= 38) {
    list.push({
      level: "high",
      category: "Heat",
      badge: `${weatherData.temperature}°C`,
      title: "Extreme heat",
      message: "Limit midday exposure and stay consistently hydrated.",
    });
  } else if (weatherData.temperature <= 5) {
    list.push({
      level: "moderate",
      category: "Cold",
      badge: `${weatherData.temperature}°C`,
      title: "Cold conditions",
      message: "Insulated layers recommended for outdoor exposure.",
    });
  }

  if (weatherData.aqi !== null && weatherData.aqi !== undefined && weatherData.aqi >= 101) {
    list.push({
      level: weatherData.aqi >= 151 ? "high" : "moderate",
      category: "Air Quality",
      badge: `AQI ${weatherData.aqi}`,
      title: `${weatherData.aqi_label} air quality`,
      message: getAqiAdvisory(weatherData.aqi),
    });
  }

  if (weatherData.uv_index >= 6) {
    list.push({
      level: weatherData.uv_index >= 8 ? "high" : "moderate",
      category: "UV",
      badge: `UV ${weatherData.uv_index}`,
      title: `${weatherData.uv_label} UV exposure`,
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

function statusDotClass(level) {
  if (level === "high") return "bg-rose-400";
  if (level === "moderate") return "bg-amber-400";
  return "bg-emerald-400";
}

function statusTextClass(level) {
  if (level === "high") return "text-rose-300";
  if (level === "moderate") return "text-amber-300";
  return "text-emerald-300";
}

async function fetchDirectOpenMeteo(city) {
  const geoRes = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`,
    { signal: AbortSignal.timeout(8000) }
  );
  if (!geoRes.ok) throw new Error("Location search service unreachable.");
  const geoData = await geoRes.json();
  if (!geoData.results?.length) {
    const notFoundErr = new Error(`City "${city}" not found.`);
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
    throw new Error("Weather service unavailable.");
  }

  const w = await wRes.value.json();
  if (w.error || !w.current) {
    throw new Error(w.reason || "Incomplete weather data received.");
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
  const condition = getWmoCondition(curr.weather_code, isDay);

  const aqiVal = aqi.current?.us_aqi ?? null;
  const uvVal = aqi.current?.uv_index ?? daily.uv_index_max?.[0] ?? 0;

  const allTimes = hourly.time || [];
  let startIdx = 0;
  if (curr.time && curr.time.length >= 13) {
    const prefix = curr.time.slice(0, 13);
    const found = allTimes.findIndex((t) => typeof t === "string" && t.startsWith(prefix));
    if (found >= 0) startIdx = found;
  }

  const hourlyList = allTimes.slice(startIdx, startIdx + 24).map((t, idx) => {
    const hIsDay = hourly.is_day?.[startIdx + idx] ?? isDay;
    const hCond = getWmoCondition(hourly.weather_code?.[startIdx + idx], hIsDay);
    const rain = hourly.precipitation_probability?.[startIdx + idx] ?? 0;
    const rawT = hourly.temperature_2m?.[startIdx + idx];
    const tempC = rawT !== undefined && rawT !== null ? Math.round(rawT) : null;
    return {
      time: idx === 0 ? "Now" : formatIsoClock(t).replace(":00 ", " "),
      condition: hCond,
      is_day: hIsDay,
      temp: tempC !== null ? `${tempC}°` : "--",
      temp_c: tempC,
      rain: rain > 10 ? `${Math.round(rain)}%` : null,
      rain_prob: Math.round(rain),
    };
  });

  const daysList = (daily.time || []).map((t, idx) => {
    const parts = t.split("-").map(Number);
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    const dCond = getWmoCondition(daily.weather_code?.[idx], 1);
    const rainMax = daily.precipitation_probability_max?.[idx] ?? 0;
    const maxC = daily.temperature_2m_max?.[idx] != null ? Math.round(daily.temperature_2m_max[idx]) : null;
    const minC = daily.temperature_2m_min?.[idx] != null ? Math.round(daily.temperature_2m_min[idx]) : null;
    return {
      day: d.toLocaleDateString("en-US", { weekday: "short" }),
      sub: idx === 0 ? "Today" : null,
      condition: dCond,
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
    time: parsedTime?.display || "Updated",
    local_time_iso: curr.time,
    local_hour: parsedTime?.hour ?? null,
    is_day: isDay,
    temperature: Math.round(curr.temperature_2m),
    apparent_temperature: Math.round(curr.apparent_temperature ?? curr.temperature_2m),
    condition,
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
      return localStorage.getItem("weathergpt_unit") === "F" ? "F" : "C";
    } catch {
      return "C";
    }
  });
  const [language, setLanguage] = useState(() => {
    try {
      const saved = localStorage.getItem("weathergpt_language");
      return LANGUAGE_OPTIONS.some((l) => l.id === saved) ? saved : "English";
    } catch {
      return "English";
    }
  });

  const [savedLocations, setSavedLocations] = useState(loadSavedLocations);
  const [newCityInput, setNewCityInput] = useState("");
  const [backendStatus, setBackendStatus] = useState({ checked: false, online: false, groq: false });

  // Assistant drawer state
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);

  const messagesEndRef = useRef(null);
  const fetchIdRef = useRef(0);
  const searchInputRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const tag = e.target?.tagName?.toLowerCase();
        if (tag !== "input" && tag !== "textarea") {
          e.preventDefault();
          searchInputRef.current?.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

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

  const fetchGroqSummary = useCallback(async (wData, currentUnit, reqId, lang = "English") => {
    setAiLoading(true);
    const fallbackSummary = buildSmartBriefing(wData, currentUnit, lang);
    try {
      const res = await fetch(`${API_BASE_URL}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: `Give a concise 2–3 sentence briefing for ${wData.city} covering how the remaining day will unfold (temperature trend, rain chance), current conditions, and practical clothing or outdoor suggestions.`,
          weather_context: wData,
          language: lang,
        }),
        signal: AbortSignal.timeout(7000),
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

  const handleSetLanguage = (nextLang) => {
    setLanguage(nextLang);
    try {
      localStorage.setItem("weathergpt_language", nextLang);
    } catch {
      // Ignore storage errors
    }
    if (weatherData) {
      const reqId = ++fetchIdRef.current;
      void fetchGroqSummary(weatherData, unit, reqId, nextLang);
    }
  };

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
        try {
          const fallback = await fetchDirectOpenMeteo(cleanCity);
          finalData = normalizeWeatherData(fallback, cleanCity);
        } catch (fallbackErr) {
          if (fallbackErr?.code === "NOT_FOUND") {
            cityNotFoundMsg = fallbackErr.message;
          } else if (!hasCache) {
            setError(fallbackErr?.message || "Failed to load weather data.");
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
        void fetchGroqSummary(finalData, unit, reqId, language);
      }

      setLoading(false);
    },
    [fetchGroqSummary, unit, language]
  );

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

  const sendChatMessage = async (text) => {
    const content = text.trim();
    if (!content || chatLoading) return;

    const priorHistory = messages.slice(-8).map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, { role: "user", content }]);
    setChatInput("");
    setChatLoading(true);

    try {
      const res = await fetch(`${API_BASE_URL}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: content,
          weather_context: weatherData,
          history: priorHistory,
          language,
        }),
        signal: AbortSignal.timeout(10000),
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
        ? language === "English"
          ? buildSmartChatReply(weatherData, content, unit)
          : buildSmartBriefing(weatherData, unit, language)
        : "Search for a city first so I can give you specific advice.";
      setMessages((prev) => [...prev, { role: "assistant", content: botReply }]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleSendChat = (e) => {
    e.preventDefault();
    void sendChatMessage(chatInput);
  };

  const navItems = [
    { name: "Weather", icon: Cloud },
    { name: "Advisories", icon: Layers },
    { name: "Maps", icon: Compass },
    { name: "Alerts", icon: Bell, badge: activeAlerts.length || null },
    { name: "Insights", icon: BarChart2 },
    { name: "Locations", icon: MapPin },
    { name: "Settings", icon: Settings },
  ];

  const displayedHourly = showFullHourly
    ? weatherData?.hourly || []
    : (weatherData?.hourly || []).slice(0, 12);

  // Weekly temp range for Apple-Weather-style horizontal range bars
  const weekBounds = useMemo(() => {
    const days = weatherData?.forecast || [];
    const lows = days.map((d) => d.min_c).filter((v) => Number.isFinite(v));
    const highs = days.map((d) => d.max_c).filter((v) => Number.isFinite(v));
    const min = lows.length ? Math.min(...lows) : 0;
    const max = highs.length ? Math.max(...highs) : 30;
    return { min, max, span: Math.max(1, max - min) };
  }, [weatherData]);

  const chatPrompts = weatherData
    ? [
      `What should I wear in ${weatherData.city}?`,
      "Will it rain today?",
      "Is air quality safe for a run?",
    ]
    : ["What can you help me with?"];

  const theme = useMemo(
    () =>
      getTimeOfDayTheme(
        weatherData?.sunrise,
        weatherData?.sunset,
        weatherData?.time,
        weatherData?.local_hour,
        weatherData?.condition || "",
        weatherData?.is_day ?? null
      ),
    [weatherData]
  );

  const locationDisplay = weatherData
    ? weatherData.country && weatherData.country.toLowerCase() !== weatherData.city.toLowerCase()
      ? `${weatherData.city}, ${weatherData.country}`
      : weatherData.city
    : "";

  const aqiColorClass = (val) => {
    if (val === null || val === undefined) return "text-slate-300";
    if (val <= 50) return "text-emerald-400";
    if (val <= 100) return "text-amber-300";
    if (val <= 150) return "text-orange-400";
    return "text-rose-400";
  };

  const uvColorClass = (val) => {
    if (val <= 2) return "text-emerald-400";
    if (val <= 5) return "text-amber-300";
    if (val <= 7) return "text-orange-400";
    return "text-rose-400";
  };

  return (
    <div
      className="flex flex-col h-screen w-full text-slate-50 overflow-hidden relative transition-colors duration-700"
      style={{
        background: theme.shellBg,
        "--panel-bg": theme.panelBg,
        "--panel-border": theme.panelBorder,
      }}
    >
      {/* Ambient full-cockpit daylight/night atmosphere */}
      <div
        className="pointer-events-none fixed inset-0 z-0 transition-opacity duration-700"
        style={{ background: theme.atmosphere }}
      />

      {/* ─── FULL-WIDTH COMMAND TOP BAR ─── */}
      <header
        className="relative z-20 w-full border-b border-white/[0.12] backdrop-blur-2xl shrink-0 transition-colors duration-500"
        style={{ background: theme.headerBg }}
      >
        <div className="w-full px-4 md:px-6 lg:px-7 h-[82px] flex items-center justify-between gap-2.5 xl:gap-4">
          {/* Brand */}
          <button
            type="button"
            onClick={() => setActiveTab("Weather")}
            className="flex items-center gap-3 shrink-0 cursor-pointer group"
          >
            <div className="w-9 h-9 rounded-xl bg-white text-slate-950 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
              <Cloud className="w-5 h-5" strokeWidth={2.2} />
            </div>
            <span className="hidden sm:inline font-semibold text-[17px] tracking-[-0.02em] text-white">
              WeatherGPT
            </span>
          </button>

          {/* Elevated Prominent Search Bar */}
          {weatherData && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (searchInput.trim()) {
                  void fetchWeather(searchInput);
                  setSearchInput("");
                  searchInputRef.current?.blur();
                }
              }}
              className="relative flex-1 min-w-[200px] group"
            >
              <div className="flex items-center h-12 rounded-xl bg-white/[0.08] border border-white/[0.16] shadow-[0_2px_14px_rgba(0,0,0,0.22)] transition-all focus-within:bg-white/[0.12] focus-within:border-sky-300/60 focus-within:ring-2 focus-within:ring-sky-400/20 hover:border-white/[0.26]">
                <Search
                  className="w-4 h-4 ml-4 text-sky-300 shrink-0"
                  strokeWidth={2}
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search city, country, or airport..."
                  className="flex-1 min-w-0 bg-transparent px-3.5 py-2.5 text-[14px] text-white placeholder-slate-300/75 focus:outline-none"
                />
                {!searchInput && (
                  <kbd className="hidden sm:inline-flex items-center justify-center text-[11px] font-medium text-slate-300 border border-white/[0.18] bg-white/[0.05] px-1.5 py-0.5 rounded-md mr-2 leading-none">
                    /
                  </kbd>
                )}
                <button
                  type="submit"
                  className="mr-1.5 px-4 py-2 rounded-lg bg-white text-slate-950 hover:bg-sky-100 text-[13px] font-semibold transition-colors cursor-pointer shrink-0"
                >
                  Search
                </button>
              </div>
            </form>
          )}

          {/* Language Switcher (shown right next to Search Bar when city loaded) */}
          {weatherData && (
            <div
              className="hidden sm:flex items-center h-12 rounded-xl bg-white/[0.06] border border-white/[0.14] p-1 gap-0.5 shrink-0"
              role="group"
              aria-label="Briefing language"
            >
              <Languages className="w-3.5 h-3.5 text-slate-300 mx-1.5 shrink-0" strokeWidth={1.85} />
              {LANGUAGE_OPTIONS.map((opt) => {
                const active = language === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSetLanguage(opt.id)}
                    title={`Briefing & Assistant in ${opt.label}`}
                    className={`h-full px-2.5 rounded-lg text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? "bg-white text-slate-950 font-semibold shadow-sm"
                        : "text-slate-300 hover:text-white hover:bg-white/[0.08]"
                    }`}
                  >
                    {opt.short}
                  </button>
                );
              })}
            </div>
          )}

          {/* Individual Standalone Feature Nav Buttons (Desktop, shown after a city is loaded) */}
          {weatherData && (
            <nav className="hidden lg:flex items-center gap-1.5 xl:gap-2 shrink-0">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.name;
                return (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => setActiveTab(item.name)}
                    className={`relative inline-flex items-center gap-1.5 px-2.5 xl:px-3.5 py-2.5 rounded-xl text-[12px] xl:text-[13px] border transition-all cursor-pointer whitespace-nowrap ${isActive
                        ? "bg-white/[0.15] border-white/[0.28] text-white font-semibold shadow-sm"
                        : "bg-white/[0.03] border-white/[0.08] text-slate-200 hover:text-white hover:bg-white/[0.1] hover:border-white/[0.18] font-medium"
                      }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${isActive ? "text-sky-300" : "text-slate-300"}`}
                      strokeWidth={isActive ? 2.1 : 1.8}
                    />
                    <span>{item.name}</span>
                    {item.badge && (
                      <span className="ml-0.5 text-[10.5px] font-bold tabular-nums text-amber-200 bg-amber-400/25 border border-amber-300/40 px-1.5 py-0.5 leading-none rounded-full">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          )}

          {/* Right Utilities */}
          <div className="flex items-center gap-2.5 shrink-0">
            {!weatherData && (
              <div
                className="flex items-center h-11 rounded-xl bg-white/[0.06] border border-white/[0.14] p-1 gap-0.5 shrink-0"
                role="group"
                aria-label="Briefing language"
              >
                <Languages className="w-3.5 h-3.5 text-slate-300 mx-1.5 shrink-0" strokeWidth={1.85} />
                {LANGUAGE_OPTIONS.map((opt) => {
                  const active = language === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSetLanguage(opt.id)}
                      title={`Briefing & Assistant in ${opt.label}`}
                      className={`h-full px-2.5 rounded-lg text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? "bg-white text-slate-950 font-semibold shadow-sm"
                          : "text-slate-300 hover:text-white hover:bg-white/[0.08]"
                      }`}
                    >
                      {opt.short}
                    </button>
                  );
                })}
              </div>
            )}
            <button
              type="button"
              onClick={() => setIsChatOpen(true)}
              className="inline-flex items-center gap-2 h-11 px-4 rounded-xl bg-sky-400/[0.14] hover:bg-sky-400/[0.22] border border-sky-300/35 text-sky-100 text-[13px] font-medium transition-colors cursor-pointer"
              aria-label="Open assistant"
            >
              <MessageSquare className="w-4 h-4 text-sky-300" strokeWidth={1.9} />
              <span className={weatherData ? "hidden xl:inline" : "inline"}>Assistant</span>
            </button>
            {weatherData && (
              <div className="flex h-11 items-center bg-white/[0.06] border border-white/[0.14] rounded-xl p-1 text-xs font-medium tabular-nums">
                <button
                  type="button"
                  onClick={() => handleSetUnit("C")}
                  className={`h-full px-3 rounded-lg cursor-pointer transition-colors ${unit === "C" ? "bg-white text-slate-950 font-semibold" : "text-slate-300 hover:text-white"
                    }`}
                >
                  °C
                </button>
                <button
                  type="button"
                  onClick={() => handleSetUnit("F")}
                  className={`h-full px-3 rounded-lg cursor-pointer transition-colors ${unit === "F" ? "bg-white text-slate-950 font-semibold" : "text-slate-300 hover:text-white"
                    }`}
                >
                  °F
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ─── MAIN CONTENT ─── */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0 min-h-0">

        {/* Scrollable Workspace */}
        <main className="flex-1 overflow-y-auto px-4 py-4 md:px-6 md:py-5 lg:px-7 lg:py-6">
          {error && (
            <div className="mb-5 px-4 py-3 rounded-xl bg-rose-500/[0.07] border border-rose-500/20 text-rose-200 text-xs flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                {error}
              </span>
              <button
                type="button"
                onClick={() => setError(null)}
                className="text-rose-300/70 hover:text-rose-100 cursor-pointer shrink-0"
                aria-label="Dismiss error"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* INITIAL LANDING */}
          {!weatherData && !loading && activeTab === "Weather" && (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-6">
              <div className="space-y-2">
                <h1 className="text-2xl font-medium tracking-[-0.03em] text-zinc-100">
                  Weather, stripped back.
                </h1>
                <p className="text-[13px] text-zinc-500 leading-relaxed">
                  Real-time conditions, precipitation radar, and air quality for any city.
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void fetchWeather(searchInput);
                }}
                className="relative w-full"
              >
                <Search
                  className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500"
                  strokeWidth={1.7}
                />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search a city, region, or airport..."
                  className="w-full bg-[#101013] border border-white/[0.1] rounded-xl pl-10 pr-20 py-3 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-white/25 transition-colors"
                  autoFocus
                />
                <button
                  type="submit"
                  className="absolute right-2 top-1/2 -translate-y-1/2 bg-zinc-100 hover:bg-white text-zinc-950 text-xs px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer"
                >
                  Search
                </button>
              </form>

              <div className="flex flex-wrap gap-1.5 justify-center">
                {savedLocations.map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => {
                      setSearchInput("");
                      void fetchWeather(loc);
                    }}
                    className="text-xs text-zinc-400 hover:text-zinc-100 bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.06] px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
                  >
                    {loc}
                  </button>
                ))}
              </div>
            </div>
          )}

          {loading && !weatherData && (
            <div className="h-full flex flex-col items-center justify-center gap-3">
              <div className="w-5 h-5 border-[1.5px] border-zinc-400 border-t-transparent rounded-full animate-spin" />
              <p className="text-zinc-500 text-xs">Loading forecast...</p>
            </div>
          )}

          {/* ─── ADVISORIES TAB (ROLE-BASED WEATHER INTELLIGENCE ENGINE) ─── */}
          {activeTab === "Advisories" && (
            <AdvisoriesView
              weatherData={weatherData}
              unit={unit}
              language={language}
              activeAlerts={activeAlerts}
            />
          )}

          {/* ─── INSIGHTS TAB ─── */}
          {activeTab === "Insights" && (
            <div className="space-y-5 w-full">
              {weatherData ? (
                <>
                  <div className="flex items-baseline justify-between">
                    <h2 className="text-lg font-medium tracking-[-0.02em] text-zinc-100">
                      Insights · {weatherData.city}
                    </h2>
                    <span className="text-xs text-zinc-500 tabular-nums">°{unit}</span>
                  </div>

                  <div className="panel rounded-2xl p-6">
                    <p className="text-[11px] uppercase tracking-[0.06em] font-medium text-zinc-400 mb-5">
                      7-Day Highs
                    </p>
                    {(() => {
                      const maxValues = (weatherData.forecast || [])
                        .map((d) => d.max_c)
                        .filter((v) => v !== null && v !== undefined && Number.isFinite(v));
                      const hi = maxValues.length ? Math.max(...maxValues) : 30;
                      const lo = maxValues.length ? Math.min(...maxValues) : 10;
                      const span = Math.max(1, hi - lo);
                      return (
                        <div className="h-44 flex items-end gap-3 pt-6">
                          {(weatherData.forecast || []).map((item, i) => {
                            const pct =
                              item.max_c !== null && item.max_c !== undefined
                                ? (item.max_c - lo) / span
                                : 0.5;
                            const barPx = Math.round(24 + pct * 108);
                            return (
                              <div
                                key={`${item.day}-${i}`}
                                className="flex-1 flex flex-col items-center group"
                              >
                                <span className="text-[11px] tabular-nums text-zinc-300 mb-2">
                                  {formatTemp(item.max_c, unit, false)}
                                </span>
                                <div
                                  style={{ height: `${barPx}px` }}
                                  className={`w-full max-w-[44px] rounded-t-md transition-colors ${i === 0
                                      ? "bg-zinc-200"
                                      : "bg-zinc-700/70 group-hover:bg-zinc-400/80"
                                    }`}
                                />
                                <span className="text-[11px] text-zinc-500 mt-2.5">
                                  {item.day}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>

                  <WeatherChart
                    hourlyItems={weatherData.hourly}
                    hourlyData={weatherData.raw_hourly}
                    unit={unit}
                  />

                  <HistoryChart key={weatherData.city} cityName={weatherData.city} unit={unit} />
                </>
              ) : (
                <div className="panel rounded-2xl p-10 text-center">
                  <BarChart2 className="w-8 h-8 text-zinc-600 mx-auto mb-3" strokeWidth={1.5} />
                  <p className="text-sm text-zinc-200 font-medium">No city selected</p>
                  <p className="text-xs text-zinc-500 mt-1 mb-5">
                    Search a city to view hourly trends and historical archive data.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab("Weather")}
                    className="px-4 py-2 rounded-lg bg-zinc-100 text-zinc-950 text-xs font-medium cursor-pointer"
                  >
                    Go to Weather
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ─── LOCATIONS TAB ─── */}
          {activeTab === "Locations" && (
            <LocationsView
              savedLocations={savedLocations}
              currentWeather={weatherData}
              unit={unit}
              newCityInput={newCityInput}
              setNewCityInput={setNewCityInput}
              onAddLocation={handleAddLocation}
              onRemoveLocation={handleRemoveLocation}
              onSelectCity={(city) => {
                setSearchInput("");
                void fetchWeather(city);
              }}
            />
          )}

          {/* ─── MAPS TAB ─── */}
          {activeTab === "Maps" && (
            <div className="space-y-4 w-full">
              <div className="panel rounded-2xl p-5">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-base font-medium tracking-[-0.01em] text-zinc-100">
                      Radar & Map{weatherData?.city ? ` · ${weatherData.city}` : ""}
                    </h2>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      OpenStreetMap dark basemap with RainViewer precipitation layer
                    </p>
                  </div>
                </div>
                <div className="h-[calc(100vh-220px)] min-h-[480px] rounded-xl overflow-hidden border border-white/[0.06]">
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
            <div className="space-y-5 w-full">
              <h2 className="text-lg font-medium tracking-[-0.02em] text-zinc-100">
                Advisories{weatherData?.city ? ` · ${weatherData.city}` : ""}
              </h2>

              {activeAlerts.length > 0 ? (
                <div className="panel rounded-2xl divide-y divide-white/[0.06]">
                  {activeAlerts.map((alert, idx) => (
                    <div key={`${alert.category}-${idx}`} className="p-5 flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${statusDotClass(alert.level)}`} />
                        <div>
                          <p className="text-[11px] uppercase tracking-[0.06em] text-zinc-500 font-medium">
                            {alert.category}
                          </p>
                          <p className="text-sm font-medium text-zinc-100 mt-0.5">{alert.title}</p>
                          <p className="text-xs text-zinc-400 mt-1 leading-relaxed">{alert.message}</p>
                        </div>
                      </div>
                      <span className={`text-xs font-medium tabular-nums shrink-0 ${statusTextClass(alert.level)}`}>
                        {alert.badge}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="panel rounded-2xl p-5 flex items-start gap-3">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" strokeWidth={1.8} />
                  <div>
                    <p className="text-sm font-medium text-zinc-100">All clear</p>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      {weatherData
                        ? `No weather or air-quality thresholds exceeded in ${weatherData.city}.`
                        : "Search a city to monitor active weather advisories."}
                    </p>
                  </div>
                </div>
              )}

              {weatherData && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="panel rounded-2xl p-5">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] uppercase tracking-[0.06em] text-zinc-500 font-medium">
                        Air Quality
                      </span>
                      <span className="text-xs tabular-nums text-zinc-300">
                        {weatherData.aqi !== null ? `${weatherData.aqi} AQI` : "—"}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-zinc-100">{weatherData.aqi_label}</p>
                    <p className="text-xs text-zinc-500 mt-1">{getAqiAdvisory(weatherData.aqi)}</p>
                  </div>

                  <div className="panel rounded-2xl p-5">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] uppercase tracking-[0.06em] text-zinc-500 font-medium">
                        UV Index
                      </span>
                      <span className="text-xs tabular-nums text-zinc-300">
                        {weatherData.uv_index}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-zinc-100">{weatherData.uv_label}</p>
                    <p className="text-xs text-zinc-500 mt-1">{getUvAdvisory(weatherData.uv_index)}</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ─── SETTINGS TAB ─── */}
          {activeTab === "Settings" && (
            <div className="space-y-4 max-w-5xl mx-auto w-full">
              <h2 className="text-lg font-medium tracking-[-0.02em] text-zinc-100">Settings</h2>
              <div className="panel rounded-2xl divide-y divide-white/[0.06]">
                <div className="flex justify-between items-center p-5">
                  <div>
                    <p className="text-sm font-medium text-zinc-100">Temperature unit</p>
                    <p className="text-xs text-zinc-500 mt-0.5">Celsius or Fahrenheit across all views</p>
                  </div>
                  <div className="flex bg-white/[0.04] border border-white/[0.08] rounded-lg p-0.5 text-xs tabular-nums">
                    <button
                      type="button"
                      onClick={() => handleSetUnit("C")}
                      className={`px-3 py-1 rounded-md cursor-pointer transition-colors ${unit === "C" ? "bg-zinc-100 text-zinc-950 font-medium" : "text-zinc-400"
                        }`}
                    >
                      °C
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetUnit("F")}
                      className={`px-3 py-1 rounded-md cursor-pointer transition-colors ${unit === "F" ? "bg-zinc-100 text-zinc-950 font-medium" : "text-zinc-400"
                        }`}
                    >
                      °F
                    </button>
                  </div>
                </div>

                <div className="flex justify-between items-center p-5">
                  <div>
                    <p className="text-sm font-medium text-zinc-100">API server</p>
                    <p className="text-xs text-zinc-500 mt-0.5 font-mono">{API_BASE_URL}</p>
                  </div>
                  <span
                    className={`flex items-center gap-1.5 text-xs ${!backendStatus.checked
                        ? "text-zinc-500"
                        : backendStatus.online
                          ? "text-emerald-400"
                          : "text-amber-400"
                      }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${!backendStatus.checked
                          ? "bg-zinc-500"
                          : backendStatus.online
                            ? "bg-emerald-400"
                            : "bg-amber-400"
                        }`}
                    />
                    {!backendStatus.checked
                      ? "Checking"
                      : backendStatus.online
                        ? "Connected"
                        : "Direct mode"}
                  </span>
                </div>

                <div className="flex justify-between items-center p-5">
                  <div>
                    <p className="text-sm font-medium text-zinc-100">Assistant model</p>
                    <p className="text-xs text-slate-400 mt-0.5">Groq GPT-OSS (120B / 20B)</p>
                  </div>
                  <span className="text-xs text-zinc-400">
                    {backendStatus.online && backendStatus.groq ? "Active" : "Local fallback"}
                  </span>
                </div>

                <div className="flex justify-between items-center p-5">
                  <div>
                    <p className="text-sm font-medium text-zinc-100">Local cache</p>
                    <p className="text-xs text-zinc-500 mt-0.5">Clear saved city snapshots and refetch</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearCache}
                    className="px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] text-xs text-zinc-200 transition-colors cursor-pointer"
                  >
                    Refresh
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ─── MAIN WEATHER VIEW ─── */}
          {weatherData && activeTab === "Weather" && (
            <div className="grid grid-cols-12 gap-5 lg:gap-6 items-stretch w-full">
              {/* Left Primary Column */}
              <section className="col-span-12 lg:col-span-8 flex flex-col">
                <div className="relative overflow-hidden panel rounded-2xl flex-1 flex flex-col">
                  {/* ─── CINEMATIC HERO WITH BLENDED SKY BACKDROP ─── */}
                  {(() => {
                    const heroSrc = selectHeroScene({
                      period: theme.period,
                      condition: weatherData.condition,
                      isDay: weatherData.is_day,
                    });
                    const humidityNum = Math.min(
                      100,
                      Math.max(0, Number.parseFloat(weatherData.humidity) || 0)
                    );
                    const windDeg = windDirectionDegrees(weatherData.wind, weatherData.wind_dir);
                    const heroBadge = buildHeroBadgeLabel(
                      weatherData.condition,
                      weatherData.is_day,
                      theme.period
                    );
                    const UvTileIcon = weatherData.is_day === 0 ? Moon : Sun;

                    return (
                      <div className="relative overflow-hidden">
                        {/* Seamless full-bleed photographic sky backdrop */}
                        <img
                          src={heroSrc}
                          alt=""
                          aria-hidden="true"
                          className="absolute inset-0 w-full h-full object-cover object-right-top pointer-events-none select-none transition-all duration-700"
                        />
                        {/* Left-to-right & bottom dark scrims for invisible seamless blend into panel */}
                        <div className="absolute inset-0 pointer-events-none bg-gradient-to-r from-[#0e1218]/92 via-[#0e1218]/65 to-transparent" />
                        <div className="absolute inset-0 pointer-events-none bg-gradient-to-t from-[#0f131a] via-transparent to-[#0e1218]/25" />

                        <div className="relative z-10 p-6 md:p-8 pb-6 flex flex-col justify-between min-h-[300px]">
                          {/* Top Row: Location + Frosted Condition Pill */}
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <button
                                type="button"
                                onClick={() => setActiveTab("Locations")}
                                className="inline-flex items-center gap-1.5 text-[18px] font-semibold tracking-[-0.015em] text-white hover:text-sky-200 transition-colors cursor-pointer"
                              >
                                <MapPin className="w-4 h-4 text-slate-300 shrink-0" strokeWidth={1.85} />
                                <span>{locationDisplay}</span>
                                <ChevronDown className="w-4 h-4 text-slate-300" />
                              </button>
                              <p className="text-xs text-slate-300/90 mt-1 tabular-nums">
                                {weatherData.time} · {theme.label}
                              </p>
                            </div>

                            <span className="inline-flex items-center gap-2 text-xs font-medium text-white px-3.5 py-1.5 rounded-full bg-white/[0.1] border border-white/[0.18] backdrop-blur-md shadow-sm shrink-0">
                              <WeatherIcon
                                condition={weatherData.condition}
                                isDay={weatherData.is_day}
                                className="w-4 h-4"
                              />
                              <span>{heroBadge}</span>
                            </span>
                          </div>

                          {/* Center: Crisp Giant Temperature & One-Line Summary */}
                          <div className="my-7">
                            <div className="flex items-start gap-1">
                              <span className="text-[76px] md:text-[88px] font-light leading-none tracking-[-0.045em] text-white tabular-nums drop-shadow-[0_2px_16px_rgba(0,0,0,0.45)]">
                                {formatTemp(weatherData.temperature, unit, false)}
                              </span>
                              <span className="text-[28px] md:text-[32px] font-light text-slate-300 leading-none pt-2">
                                °{unit}
                              </span>
                            </div>
                            <p className="text-[15px] text-slate-200 mt-2.5 tabular-nums font-normal">
                              {weatherData.condition} · Feels like{" "}
                              {formatTemp(weatherData.apparent_temperature, unit, false)}
                            </p>
                          </div>

                          {/* Bottom Row: 5 Frosted Glass Metric Tiles */}
                          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                            {/* Humidity with inline progress bar */}
                            <div className="rounded-xl bg-[#0e1218]/60 border border-white/[0.14] backdrop-blur-md px-3.5 py-3 flex flex-col justify-between">
                              <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.06em] text-slate-300 font-semibold">
                                <Droplets className="w-3.5 h-3.5 text-slate-300" strokeWidth={1.8} />
                                Humidity
                              </span>
                              <div className="flex items-center gap-2.5 mt-1.5">
                                <span className="text-[15px] font-semibold text-white tabular-nums shrink-0">
                                  {weatherData.humidity}
                                </span>
                                <div className="flex-1 h-1.5 rounded-full bg-white/[0.14] overflow-hidden">
                                  <div
                                    style={{ width: `${humidityNum}%` }}
                                    className="h-full rounded-full bg-gradient-to-r from-indigo-400 via-sky-400 to-sky-200"
                                  />
                                </div>
                              </div>
                            </div>

                            {/* Wind with directional compass badge */}
                            <div className="rounded-xl bg-[#0e1218]/60 border border-white/[0.14] backdrop-blur-md px-3.5 py-3 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.06em] text-slate-300 font-semibold">
                                  <Wind className="w-3.5 h-3.5 text-slate-300" strokeWidth={1.8} />
                                  Wind
                                </span>
                                <p className="text-[15px] font-semibold text-white tabular-nums mt-1.5 truncate">
                                  {weatherData.wind}
                                </p>
                              </div>
                              <div
                                className="w-7 h-7 rounded-full border border-white/[0.18] bg-white/[0.06] flex items-center justify-center shrink-0"
                                title={`Wind direction: ${weatherData.wind_dir || "Calm"}`}
                              >
                                <Navigation
                                  className="w-3.5 h-3.5 text-slate-100 fill-slate-100/80 transition-transform duration-500"
                                  style={{ transform: `rotate(${windDeg}deg)` }}
                                />
                              </div>
                            </div>

                            {/* Pressure */}
                            <div className="rounded-xl bg-[#0e1218]/60 border border-white/[0.14] backdrop-blur-md px-3.5 py-3">
                              <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.06em] text-slate-300 font-semibold">
                                <Gauge className="w-3.5 h-3.5 text-slate-300" strokeWidth={1.8} />
                                Pressure
                              </span>
                              <p className="text-[15px] font-semibold text-white tabular-nums mt-1.5">
                                {weatherData.pressure}
                              </p>
                            </div>

                            {/* Visibility */}
                            <div className="rounded-xl bg-[#0e1218]/60 border border-white/[0.14] backdrop-blur-md px-3.5 py-3">
                              <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.06em] text-slate-300 font-semibold">
                                <Eye className="w-3.5 h-3.5 text-slate-300" strokeWidth={1.8} />
                                Visibility
                              </span>
                              <p className="text-[15px] font-semibold text-white tabular-nums mt-1.5">
                                {weatherData.visibility}
                              </p>
                            </div>

                            {/* UV Index */}
                            <div className="rounded-xl bg-[#0e1218]/60 border border-white/[0.14] backdrop-blur-md px-3.5 py-3">
                              <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.06em] text-slate-300 font-semibold">
                                <UvTileIcon className="w-3.5 h-3.5 text-slate-300" strokeWidth={1.8} />
                                UV Index
                              </span>
                              <p className="text-[15px] font-semibold text-white tabular-nums mt-1.5">
                                {weatherData.uv_index}{" "}
                                <span className={`font-medium ${uvColorClass(weatherData.uv_index)}`}>
                                  {weatherData.uv_label}
                                </span>
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="relative z-10 px-6 md:px-8 pb-6 flex-1 flex flex-col justify-between">

                    {/* ─── HOURLY FORECAST CURVE ─── */}
                    <HourlyForecastStrip
                      items={displayedHourly}
                      totalCount={(weatherData.hourly || []).length}
                      showFullHourly={showFullHourly}
                      onToggleExpand={() => setShowFullHourly((prev) => !prev)}
                      unit={unit}
                      sunrise={weatherData.sunrise}
                      sunset={weatherData.sunset}
                      localHour={weatherData.local_hour}
                    />

                    {/* ─── 7-DAY FORECAST ─── */}
                    <div className="py-6 border-t border-white/[0.1]">
                      <div className="flex items-center justify-between mb-3">
                        <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-200">
                          <Calendar className="w-3.5 h-3.5 text-amber-300" strokeWidth={1.85} />
                          7-Day Forecast
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveTab("Insights")}
                          className="text-[11px] font-medium text-slate-300 hover:text-white flex items-center gap-0.5 transition-colors cursor-pointer"
                        >
                          Trends
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="divide-y divide-white/[0.07]">
                        {(weatherData.forecast || []).map((day, idx) => {
                          const leftPct = Number.isFinite(day.min_c)
                            ? ((day.min_c - weekBounds.min) / weekBounds.span) * 100
                            : 0;
                          const rightPct = Number.isFinite(day.max_c)
                            ? ((day.max_c - weekBounds.min) / weekBounds.span) * 100
                            : 100;
                          const widthPct = Math.max(8, rightPct - leftPct);

                          return (
                            <div
                              key={`${day.day}-${idx}`}
                              className="grid grid-cols-12 items-center gap-2 py-2.5 px-1.5 text-[13px] hover:bg-white/[0.04] rounded-lg transition-colors"
                            >
                              <span
                                className={`col-span-3 sm:col-span-2 ${day.active ? "text-white font-semibold" : "text-slate-200 font-medium"
                                  }`}
                              >
                                {day.sub || day.day}
                              </span>

                              <div className="col-span-2 flex items-center gap-2">
                                <WeatherIcon
                                  condition={day.condition}
                                  isDay={1}
                                  className="w-4 h-4 shrink-0"
                                />
                                {day.rain ? (
                                  <span className="text-[11px] font-medium text-sky-300 tabular-nums">
                                    {day.rain}
                                  </span>
                                ) : null}
                              </div>

                              <div className="col-span-7 sm:col-span-8 flex items-center gap-3 tabular-nums">
                                <span className="w-8 text-right text-slate-300 text-xs font-medium">
                                  {formatTemp(day.min_c, unit, false)}
                                </span>
                                <div className="flex-1 h-1.5 rounded-full bg-white/[0.1] relative overflow-hidden">
                                  <div
                                    style={{
                                      left: `${leftPct}%`,
                                      width: `${widthPct}%`,
                                    }}
                                    className="absolute inset-y-0 rounded-full bg-gradient-to-r from-sky-400 via-amber-200 to-amber-400"
                                  />
                                </div>
                                <span className="w-8 text-white font-semibold text-xs">
                                  {formatTemp(day.max_c, unit, false)}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* Right Rail */}
              <section className="col-span-12 lg:col-span-4 flex flex-col gap-4 h-full">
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
                    <div className="panel rounded-2xl p-4">
                      <div className="flex items-center justify-between mb-1">
                        <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-200">
                          <Sun className="w-3.5 h-3.5 text-amber-300" strokeWidth={1.85} />
                          Sun & Moon
                        </span>
                        <span
                          className={`text-[11px] font-medium ${isDay ? "text-amber-300" : "text-indigo-300"
                            }`}
                        >
                          {isDay ? "Daytime" : "Night"}
                        </span>
                      </div>

                      <div className="relative h-24 w-full flex items-center justify-center">
                        <svg viewBox="0 0 200 95" className="w-full h-full overflow-visible">
                          <path
                            d="M 30 85 A 70 70 0 0 1 170 85"
                            fill="none"
                            stroke="rgba(255,255,255,0.14)"
                            strokeWidth="2"
                            strokeDasharray="3 4"
                          />
                          <path
                            d="M 30 85 A 70 70 0 0 1 170 85"
                            fill="none"
                            stroke={isDay ? "rgba(251,191,36,0.72)" : "rgba(165,180,252,0.35)"}
                            strokeWidth="2"
                          />
                          <g transform={`translate(${sunX}, ${sunY})`}>
                            <circle r="5.5" fill={isDay ? "#fde047" : "#a5b4fc"} />
                            <circle
                              r="11"
                              fill={isDay ? "rgba(253,224,71,0.22)" : "rgba(165,180,252,0.16)"}
                            />
                          </g>
                        </svg>
                        <div className="absolute top-11 flex flex-col items-center pointer-events-none">
                          <span className="text-xs font-semibold text-white tabular-nums">
                            {daylight}
                          </span>
                          <span className="text-[10px] text-slate-300">Daylight</span>
                        </div>
                      </div>

                      <div className="flex justify-between items-center pt-1 pb-3 border-b border-white/[0.1] text-xs tabular-nums">
                        <div className="flex items-center gap-1.5">
                          <Sunrise className="w-3.5 h-3.5 text-amber-300" strokeWidth={1.8} />
                          <span className="text-white font-medium">{weatherData.sunrise}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-white font-medium">{weatherData.sunset}</span>
                          <Sunset className="w-3.5 h-3.5 text-orange-300" strokeWidth={1.8} />
                        </div>
                      </div>

                      <div className="pt-3 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2.5">
                          <MoonPhaseGlyph phase={moon.phase} size={18} />
                          <span className="text-slate-100 font-medium">{moon.name}</span>
                        </div>
                        <span className="text-[11px] text-slate-300 tabular-nums font-medium">
                          {moon.illum}%
                        </span>
                      </div>
                    </div>
                  );
                })()}

                {/* Air Quality */}
                <div className="panel rounded-2xl p-4">
                  <div className="flex justify-between items-center mb-3">
                    <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-200">
                      <Leaf className="w-3.5 h-3.5 text-emerald-400" strokeWidth={1.85} />
                      Air Quality
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab("Alerts")}
                      className="text-[11px] font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
                    >
                      Details
                    </button>
                  </div>
                  {(() => {
                    const aqiVal = weatherData.aqi;
                    const hasAqi = aqiVal !== null && aqiVal !== undefined;
                    return (
                      <>
                        <div className="flex items-baseline justify-between mb-1">
                          <span className="text-2xl font-medium tracking-[-0.03em] text-white tabular-nums">
                            {hasAqi ? aqiVal : "—"}
                          </span>
                          <span className={`text-xs font-semibold ${aqiColorClass(aqiVal)}`}>
                            {weatherData.aqi_label}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 mb-3.5 leading-relaxed">
                          {getAqiAdvisory(aqiVal)}
                        </p>
                        <div className="relative w-full h-1.5 rounded-full bg-gradient-to-r from-emerald-400 via-amber-300 via-orange-400 to-rose-500">
                          {hasAqi && (
                            <div
                              style={{ left: `${Math.min(98, Math.max(2, (aqiVal / 300) * 100))}%` }}
                              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-white ring-2 ring-[#0f172a] pointer-events-none"
                            />
                          )}
                        </div>
                      </>
                    );
                  })()}
                </div>

                {/* UV Index */}
                <div className="panel rounded-2xl p-4">
                  <div className="flex justify-between items-center mb-3">
                    <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-200">
                      <Sun className="w-3.5 h-3.5 text-amber-300" strokeWidth={1.85} />
                      UV Index
                    </span>
                    <span className="text-[11px] text-slate-300 tabular-nums font-medium">0–12+</span>
                  </div>
                  {(() => {
                    const uvVal = typeof weatherData.uv_index === "number" ? weatherData.uv_index : 0;
                    return (
                      <>
                        <div className="flex items-baseline justify-between mb-1">
                          <span className="text-2xl font-medium tracking-[-0.03em] text-white tabular-nums">
                            {uvVal}
                          </span>
                          <span className={`text-xs font-semibold ${uvColorClass(uvVal)}`}>
                            {weatherData.uv_label}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 mb-3.5 leading-relaxed">
                          {getUvAdvisory(uvVal)}
                        </p>
                        <div className="relative w-full h-1.5 rounded-full bg-gradient-to-r from-emerald-400 via-amber-300 to-rose-500">
                          <div
                            style={{ left: `${Math.min(98, Math.max(2, (uvVal / 12) * 100))}%` }}
                            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-white ring-2 ring-[#0f172a] pointer-events-none"
                          />
                        </div>
                      </>
                    );
                  })()}
                </div>

                {/* Briefing (placed below UV Index to align both columns evenly) */}
                <div className="panel rounded-2xl p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-2.5">
                      <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-amber-300">
                        <Sparkles className="w-3.5 h-3.5" strokeWidth={1.85} />
                        Briefing · {LANGUAGE_OPTIONS.find((l) => l.id === language)?.short || "EN"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsChatOpen(true)}
                        className="text-[11px] font-medium text-sky-300 hover:text-sky-200 flex items-center gap-0.5 transition-colors cursor-pointer shrink-0"
                      >
                        Ask more
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {aiLoading ? (
                      <div className="flex items-center gap-2 text-xs text-slate-300 py-1">
                        <span className="w-3 h-3 border border-sky-300 border-t-transparent rounded-full animate-spin" />
                        <span>Preparing summary...</span>
                      </div>
                    ) : (
                      <p className="text-[12.5px] leading-relaxed text-slate-200">
                        {aiSummary || buildSmartBriefing(weatherData, unit, language)}
                      </p>
                    )}
                  </div>
                </div>
              </section>
            </div>
          )}
        </main>

        {/* Mobile/tablet bottom nav */}
        <nav
          className="lg:hidden flex items-center justify-around border-t border-white/[0.1] backdrop-blur-xl py-2 px-1 shrink-0"
          style={{ background: theme.headerBg }}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.name;
            return (
              <button
                key={item.name}
                type="button"
                onClick={() => setActiveTab(item.name)}
                className={`relative flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg text-[10px] font-medium cursor-pointer ${isActive ? "text-sky-300" : "text-slate-300"
                  }`}
              >
                <Icon className="w-4 h-4" strokeWidth={1.8} />
                <span>{item.name}</span>
                {item.badge && (
                  <span className="absolute -top-0.5 right-1 w-1.5 h-1.5 bg-amber-400 rounded-full" />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* ─── ASSISTANT DRAWER ─── */}
      {isChatOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[2px] animate-fadeIn"
          onClick={() => setIsChatOpen(false)}
        >
          <div
            className="w-full max-w-md h-full bg-[#0c0c0f] border-l border-white/[0.08] p-5 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-white/[0.06]">
              <div>
                <h3 className="font-medium text-sm text-zinc-100">Assistant</h3>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  {weatherData ? `Context · ${weatherData.city}` : "No city selected"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsChatOpen(false)}
                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-100 hover:bg-white/[0.05] transition-colors cursor-pointer"
                aria-label="Close assistant"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-5 space-y-4 pr-1">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col justify-center space-y-5 px-1">
                  <div>
                    <p className="text-sm font-medium text-zinc-200">Ask about the forecast</p>
                    <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
                      Get clothing, travel, rain, or air-quality advice tailored to current telemetry.
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    {chatPrompts.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendChatMessage(prompt)}
                        className="w-full text-left px-3 py-2.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.06] text-xs text-zinc-300 transition-colors cursor-pointer"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((m, i) => (
                  <div
                    key={i}
                    className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`px-3.5 py-2.5 rounded-xl text-[13px] max-w-[85%] leading-relaxed ${m.role === "user"
                          ? "bg-zinc-100 text-zinc-950 font-medium"
                          : "bg-white/[0.04] border border-white/[0.06] text-zinc-200"
                        }`}
                    >
                      {m.content}
                    </div>
                  </div>
                ))
              )}

              {chatLoading && (
                <div className="flex justify-start">
                  <div className="px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.06] text-xs text-zinc-500 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 bg-zinc-500 rounded-full animate-pulse" />
                    <span>Thinking</span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            <form onSubmit={handleSendChat} className="pt-3 border-t border-white/[0.06] flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask a question..."
                className="flex-1 bg-white/[0.03] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-white/20"
              />
              <button
                type="submit"
                disabled={chatLoading || !chatInput.trim()}
                className="px-3 bg-zinc-100 hover:bg-white disabled:opacity-40 text-zinc-950 rounded-lg transition-colors cursor-pointer"
                aria-label="Send message"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
