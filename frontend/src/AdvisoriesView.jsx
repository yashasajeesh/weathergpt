import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  User,
  Sprout,
  Waves,
  Plane,
  Building2,
  Sparkles,
  AlertTriangle,
  ShieldCheck,
  Send,
  Wind,
  Droplets,
  Eye,
  Thermometer,
  CloudRain,
  Cloud,
  Gauge,
  Compass,
  Info,
  Sunrise,
  Sunset,
  Clock,
  CalendarDays,
  CheckCircle2,
  Activity,
} from "lucide-react";
import { API_BASE_URL } from "./config";
import { WeatherIcon } from "./WeatherIcon";

const PROFILES = [
  {
    id: "General",
    label: "General User",
    short: "General",
    icon: User,
    accent: "text-sky-300",
    barColor: "bg-sky-400",
    badgeClass: "bg-sky-400/20 text-sky-200 border-sky-300/40",
    activeBg:
      "bg-sky-500/[0.15] border-sky-300/60 shadow-[0_0_24px_-8px_rgba(56,189,248,0.45)]",
    description: "Daily temperature, rain, wind, forecast, and travel precautions.",
    prompts: [
      "Should I carry an umbrella today?",
      "What should I wear this evening?",
      "Is it good weather for commuting?",
    ],
    disclaimer: null,
  },
  {
    id: "Agriculture",
    label: "Agriculture Mode",
    short: "Agriculture",
    icon: Sprout,
    accent: "text-emerald-300",
    barColor: "bg-emerald-400",
    badgeClass: "bg-emerald-400/20 text-emerald-200 border-emerald-300/40",
    activeBg:
      "bg-emerald-500/[0.15] border-emerald-300/60 shadow-[0_0_24px_-8px_rgba(52,211,153,0.45)]",
    description:
      "Rainfall, humidity, wind, soil conditions, field suitability, and irrigation considerations.",
    prompts: [
      "Are conditions suitable for outdoor field work?",
      "Should irrigation be paused for rain?",
      "How will humidity and wind affect crops today?",
    ],
    disclaimer:
      "General weather guidance only. Combine with local soil tests, crop stage, and agronomic advice before making irrigation or spraying decisions.",
  },
  {
    id: "Marine & Coastal",
    label: "Marine & Coastal Mode",
    short: "Marine & Coastal",
    icon: Waves,
    accent: "text-cyan-300",
    barColor: "bg-cyan-400",
    badgeClass: "bg-cyan-400/20 text-cyan-200 border-cyan-300/40",
    activeBg:
      "bg-cyan-500/[0.15] border-cyan-300/60 shadow-[0_0_24px_-8px_rgba(34,211,238,0.45)]",
    description:
      "Coastal wind, storm risk, wave height/period where available, visibility, and severe weather.",
    prompts: [
      "How are coastal wind and wave conditions?",
      "Any storm or visibility risks near shore?",
      "Is it safe for small boats today?",
    ],
    disclaimer:
      "Informational coastal weather overview. Always verify official marine forecasts and harbor advisories before departing.",
  },
  {
    id: "Aviation",
    label: "Aviation Mode",
    short: "Aviation",
    icon: Plane,
    accent: "text-indigo-300",
    barColor: "bg-indigo-400",
    badgeClass: "bg-indigo-400/20 text-indigo-200 border-indigo-300/40",
    activeBg:
      "bg-indigo-500/[0.16] border-indigo-300/60 shadow-[0_0_24px_-8px_rgba(129,140,248,0.45)]",
    description:
      "Surface and upper-level wind, visibility, precipitation, thunderstorms, and cloud cover.",
    prompts: [
      "Summarize wind, visibility, and cloud cover.",
      "Are thunderstorms or heavy rain expected?",
      "How do winds change at 80m and 120m?",
    ],
    disclaimer:
      "Informational prototype only — this system does NOT replace official aviation weather services, METAR/TAF reports, or pre-flight operational briefings.",
  },
  {
    id: "Smart City",
    label: "Smart City Mode",
    short: "Smart City",
    icon: Building2,
    accent: "text-amber-300",
    barColor: "bg-amber-400",
    badgeClass: "bg-amber-400/20 text-amber-200 border-amber-300/40",
    activeBg:
      "bg-amber-500/[0.15] border-amber-300/60 shadow-[0_0_24px_-8px_rgba(251,191,36,0.42)]",
    description:
      "Rainfall intensity, urban disruption risk, potential waterlogging, alerts, and infrastructure monitoring.",
    prompts: [
      "What is the waterlogging risk over the next 12 hours?",
      "Which weather alerts need monitoring right now?",
      "How might rain and wind impact evening traffic?",
    ],
    disclaimer:
      "Urban risk levels are derived from meteorological telemetry only. Confirm flood-prone streets and drainage status with official municipal GIS and emergency feeds.",
  },
];

function formatTemp(valC, unit) {
  if (valC === null || valC === undefined || Number.isNaN(Number(valC))) return "--";
  const num = Number(valC);
  const out = unit === "F" ? Math.round((num * 9) / 5 + 32) : Math.round(num);
  return `${out}°${unit}`;
}

function formatTempCompact(valC, unit) {
  if (valC === null || valC === undefined || Number.isNaN(Number(valC))) return "--";
  const num = Number(valC);
  const out = unit === "F" ? Math.round((num * 9) / 5 + 32) : Math.round(num);
  return `${out}°`;
}

function parseWindSpeed(windStr) {
  const match = String(windStr || "").match(/[\d.]+/);
  return match ? Number(match[0]) : 0;
}

function parseVisibilityKm(visStr) {
  const match = String(visStr || "").match(/[\d.]+/);
  return match ? Number(match[0]) : null;
}

function buildDeepLocalAdvisory(profileId, weatherData, extra, language, unit) {
  if (!weatherData) return "";
  const city = weatherData.city || "your location";
  const cond = (weatherData.condition || "mixed conditions").toLowerCase();
  const tempStr = formatTemp(weatherData.temperature, unit);
  const feelsStr = formatTemp(weatherData.apparent_temperature, unit);
  const hum = weatherData.humidity || "--";
  const wind = weatherData.wind || "--";
  const press = weatherData.pressure || "--";
  const vis = weatherData.visibility || "--";
  const aqi = weatherData.aqi;
  const aqiLabel = weatherData.aqi_label || "";
  const uv = weatherData.uv_index;
  const uvLabel = weatherData.uv_label || "";
  const sunrise = weatherData.sunrise || "--";
  const sunset = weatherData.sunset || "--";

  const hourly = (weatherData.hourly || []).slice(0, 12);
  const temps = hourly.map((h) => h.temp_c).filter((v) => v != null);
  const low12 = temps.length ? formatTemp(Math.min(...temps), unit) : tempStr;
  const high12 = temps.length ? formatTemp(Math.max(...temps), unit) : tempStr;
  const peakRainItem = hourly.reduce(
    (best, h) => ((h.rain_prob || 0) > (best.rain_prob || 0) ? h : best),
    { rain_prob: 0, time: "" }
  );
  const maxRain = peakRainItem.rain_prob || 0;
  const peakTime = peakRainItem.time || "";
  const forecast = weatherData.forecast || [];
  const tmrw = forecast[1];
  const wettest = forecast.reduce(
    (best, d) => ((d.rain_prob || 0) > (best?.rain_prob || 0) ? d : best),
    null
  );
  const isStorm = /thunder|storm|hail/.test(cond);

  if (language === "ಕನ್ನಡ") {
    const p1 = `${city} (${profileId}): ಸದ್ಯ ${tempStr} (ಅನುಭವ ${feelsStr}) ಮತ್ತು ${cond} ಹವಾಮಾನವಿದೆ. ತೇವಾಂಶ ${hum}, ವಾಯು ಒತ್ತಡ ${press}, ದೃಶ್ಯತೆ ${vis} ಹಾಗೂ ಗಾಳಿ ${wind} ವೇಗದಲ್ಲಿ ಬೀಸುತ್ತಿದೆ.`;
    const p2 = `ಮುಂದಿನ 12 ಗಂಟೆಗಳಲ್ಲಿ ತಾಪಮಾನ ${low12} ಯಿಂದ ${high12} ನಡುವೆ ಇರಲಿದ್ದು, ಮಳೆ ಸಾಧ್ಯತೆ ${
      maxRain >= 25 ? `${peakTime || "ಮುಂದಿನ ಗಂಟೆಗಳಲ್ಲಿ"} ಗರಿಷ್ಠ ${maxRain}%` : `ಕಡಿಮೆ (ಗರಿಷ್ಠ ${maxRain}%)`
    }. ಸೂರ್ಯೋದಯ ${sunrise}, ಸೂರ್ಯಾಸ್ತ ${sunset}.`;
    const p3 = `ಗಾಳಿಯ ಗುಣಮಟ್ಟ ${aqi != null ? `${aqi} AQI (${aqiLabel})` : "ಲಭ್ಯವಿಲ್ಲ"}, UV ಸೂಚ್ಯಂಕ ${
      uv != null ? `${uv} (${uvLabel})` : "ಲಭ್ಯವಿಲ್ಲ"
    }. ${aqi != null && aqi > 100 ? "ಹೊರಗಿನ ಶ್ರಮದ ಕೆಲಸಗಳನ್ನು ಮಿತಿಗೊಳಿಸಿ." : "ಸದ್ಯಕ್ಕೆ ಗಾಳಿಯ ಗುಣಮಟ್ಟ ಸಹ್ಯವಾಗಿದೆ."}`;
    const tmrwKn = tmrw
      ? ` ನಾಳೆ (${tmrw.day}): ${formatTemp(tmrw.min_c, unit)}–${formatTemp(tmrw.max_c, unit)}.`
      : "";
    const roleKn =
      profileId === "Aviation"
        ? "ಇದು ಮಾಹಿತಿ ಪ್ರೋಟೋಟೈಪ್ ಮಾತ್ರ; ಅಧಿಕೃತ METAR/TAF ವರದಿಗಳನ್ನೇ ಅನುಸರಿಸಿ."
        : profileId === "Agriculture"
        ? "ಸ್ಥಳೀಯ ಮಣ್ಣು ಮತ್ತು ಬೆಳೆ ಸ್ಥಿತಿಯನ್ನು ಪರಿಗಣಿಸಿ ನೀರಾವರಿ ಹಾಗೂ ಕ್ಷೇತ್ರ ಕಾರ್ಯ ಯೋಜಿಸಿ."
        : profileId === "Marine & Coastal"
        ? "ಹೊರಡುವ ಮೊದಲು ಅಧಿಕೃತ ಕರಾವಳಿ ಮುನ್ಸೂಚನೆ ಪರಿಶೀಲಿಸಿ."
        : profileId === "Smart City"
        ? "ಮಳೆ ಹೆಚ್ಚಾದರೆ ಜಲಾವೃತ ಪ್ರದೇಶಗಳಿಗಾಗಿ ನಗರ ಪಾಲಿಕೆ ಎಚ್ಚರಿಕೆಗಳನ್ನು ಗಮನಿಸಿ."
        : "ದೈನಂದಿನ ಪ್ರಯಾಣಕ್ಕೆ ಆರಾಮದಾಯಕ ಬಟ್ಟೆ ಮತ್ತು ಅಗತ್ಯವಿದ್ದರೆ ಛತ್ರಿ ಬಳಸಿ.";
    return `${p1}\n\n${p2}\n\n${p3}\n\n${roleKn}${tmrwKn}`;
  }

  if (language === "हिंदी") {
    const p1 = `${city} (${profileId}): अभी तापमान ${tempStr} (महसूस ${feelsStr}) और मौसम ${cond} है। नमी ${hum}, वायुदाब ${press}, दृश्यता ${vis} तथा हवा की गति ${wind} है।`;
    const p2 = `अगले 12 घंटों में तापमान ${low12} से ${high12} के बीच रहने की संभावना है और बारिश की संभावना ${
      maxRain >= 25 ? `${peakTime || "आने वाले घंटों"} के आसपास अधिकतम ${maxRain}%` : `कम है (अधिकतम ${maxRain}%)`
    }। सूर्योदय ${sunrise}, सूर्यास्त ${sunset}।`;
    const p3 = `वायु गुणवत्ता ${aqi != null ? `${aqi} AQI (${aqiLabel})` : "उपलब्ध नहीं"}, UV इंडेक्स ${
      uv != null ? `${uv} (${uvLabel})` : "उपलब्ध नहीं"
    }। ${aqi != null && aqi > 100 ? "बाहरी भारी गतिविधि सीमित रखें।" : "वायु स्थिति फ़िलहाल सामान्य है।"}`;
    const tmrwHi = tmrw
      ? ` कल (${tmrw.day}): ${formatTemp(tmrw.min_c, unit)}–${formatTemp(tmrw.max_c, unit)}।`
      : "";
    const roleHi =
      profileId === "Aviation"
        ? "यह केवल सूचनात्मक प्रोटोटाइप है; आधिकारिक METAR/TAF ब्रीफिंग का विकल्प नहीं है।"
        : profileId === "Agriculture"
        ? "स्थानीय मिट्टी और फसल की स्थिति देखकर ही सिंचाई व खेत कार्य की योजना बनाएं।"
        : profileId === "Marine & Coastal"
        ? "समुद्र में जाने से पहले आधिकारिक तटीय पूर्वानुमान की पुष्टि करें।"
        : profileId === "Smart City"
        ? "तेज़ बारिश की स्थिति में नगर निगम और आपातकालीन अलर्ट देखते रहें।"
        : "मौसम के अनुसार आरामदायक कपड़े पहनें और बारिश की संभावना होने पर छाता साथ रखें।";
    return `${p1}\n\n${p2}\n\n${p3}\n\n${roleHi}${tmrwHi}`;
  }

  const p1 = `Current conditions across ${city} show ${cond} skies at ${tempStr} (feels like ${feelsStr}). Atmospheric readings stand at ${hum} relative humidity, ${press} pressure, and ${vis} visibility, with steady winds of ${wind}.`;

  const tempRange = low12 !== high12 ? `between ${low12} and ${high12}` : `steady near ${tempStr}`;
  const rainWindow =
    maxRain >= 35
      ? `rain probability peaks at ${maxRain}% around ${peakTime || "the coming hours"}, so plan outdoor activities around that window`
      : `precipitation risk stays low (peaking at ${maxRain}%${peakTime && maxRain > 0 ? ` around ${peakTime}` : ""})`;
  const daylight = sunrise !== "--" && sunset !== "--" ? ` Daylight spans ${sunrise} to ${sunset}.` : "";
  const p2 = `Over the next 12 hours, temperatures trend ${tempRange}, while ${rainWindow}.${daylight}`;

  const aqiNote =
    aqi == null
      ? "Air quality readings are currently unavailable."
      : aqi <= 50
      ? `Air quality is clean at ${aqi} AQI (${aqiLabel || "Good"}), favorable for outdoor activity.`
      : aqi <= 100
      ? `Air quality is ${aqi} AQI (${aqiLabel || "Moderate"}); acceptable for most people, though unusually sensitive individuals should pace prolonged exertion.`
      : `Air quality is elevated at ${aqi} AQI (${aqiLabel || "Sensitive"}); reduce strenuous outdoor exposure.`;
  const uvNote =
    uv == null
      ? ""
      : uv <= 2
      ? ` UV index is low (${uv} ${uvLabel}), needing minimal sun protection.`
      : uv <= 5
      ? ` UV index is moderate (${uv} ${uvLabel}); SPF 30+ and sunglasses are advised around midday.`
      : ` UV index is elevated (${uv} ${uvLabel}); prioritize shade and regular sunscreen reapplication.`;
  const stormNote = isStorm
    ? " Convective storm conditions are active — expect gusty shifts and reduced visibility."
    : "";
  const p3 = `${aqiNote}${uvNote}${stormNote}`;

  let action = "";
  if (profileId === "Agriculture") {
    const soilM = extra?.current?.soil_moisture_0_to_1cm;
    const soilT = extra?.current?.soil_temperature_0cm;
    const et0 = (extra?.hourly?.evapotranspiration || []).find((v) => v != null);
    const soilInfo =
      soilM != null
        ? ` Surface soil moisture reads ${soilM.toFixed(2)} m³/m³${soilT != null ? ` at ${formatTemp(soilT, unit)}` : ""}.`
        : "";
    const etInfo = et0 != null ? ` Evapotranspiration is near ${et0.toFixed(2)} mm/hr.` : "";
    action =
      maxRain >= 50
        ? `Agriculture guidance: plan outdoor field work, spraying, and irrigation around the ${maxRain}% rain window.${soilInfo}${etInfo} Confirm local soil drainage and crop stage before taking action.`
        : `Agriculture guidance: generally steady weather supports routine outdoor farm planning.${soilInfo}${etInfo} Weigh humidity and wind against local soil tests before adjusting irrigation.`;
  } else if (profileId === "Marine & Coastal") {
    const waveH = extra?.current?.wave_height;
    const waveP = extra?.current?.wave_period;
    const waveInfo =
      waveH != null
        ? `Coastal wave height is near ${waveH} m${waveP != null ? ` (${waveP}s period)` : ""}.`
        : "Wave height data is unavailable for this inland coordinate; wind and storm metrics are tracked instead.";
    action = `Marine & Coastal guidance: ${waveInfo} Monitor wind (${wind}), visibility (${vis}), and ${
      isStorm ? "active storm signatures" : `${maxRain}% shower probability`
    }. Always verify official marine forecasts and harbor advisories before departing.`;
  } else if (profileId === "Aviation") {
    const w80 = (extra?.hourly?.wind_speed_80m || []).find((v) => v != null);
    const w120 = (extra?.hourly?.wind_speed_120m || []).find((v) => v != null);
    const cloud = extra?.current?.cloud_cover;
    const upper =
      w80 != null || w120 != null
        ? ` Upper-level winds read ${w80 != null ? `${Math.round(w80)} km/h` : "--"} at 80m and ${w120 != null ? `${Math.round(w120)} km/h` : "--"} at 120m.`
        : "";
    action = `Aviation guidance: surface wind ${wind}, visibility ${vis}, cloud cover ${
      cloud != null ? `${cloud}%` : "--"
    }, pressure reference ${press}.${upper} ${
      isStorm ? "Thunderstorm hazard active." : `Precipitation probability peaks at ${maxRain}%.`
    } Informational prototype only — always verify official METAR/TAF reports and pre-flight briefings.`;
  } else if (profileId === "Smart City") {
    const risk = isStorm || maxRain >= 75 ? "High" : maxRain >= 45 ? "Moderate" : "Low";
    action = `Smart City guidance: urban disruption and waterlogging risk is ${risk} (peak rain ${maxRain}%, wind ${wind}, visibility ${vis}). ${
      risk === "High"
        ? "Prioritize drainage checks, transit contingencies, and low-lying corridor alerts."
        : risk === "Moderate"
        ? "Keep drainage and evening peak-traffic monitoring active for localized showers."
        : "Low weather disruption risk to urban transport and drainage systems."
    } Confirm flood-prone locations with official municipal GIS feeds.`;
  } else {
    action =
      maxRain >= 50
        ? "General advice: carry an umbrella and allow extra travel time during peak shower windows."
        : weatherData.temperature >= 24
        ? "General advice: breathable daytime layers work well, with a light option ready after dusk."
        : weatherData.temperature <= 18
        ? "General advice: wear comfortable layers, especially during cooler morning and late-evening hours."
        : "General advice: comfortable everyday layers suit both commuting and outdoor errands.";
  }

  const tmrwNote = tmrw
    ? ` Tomorrow (${tmrw.day}) trends ${formatTempCompact(tmrw.min_c, unit)}–${formatTempCompact(tmrw.max_c, unit)} (${(
        tmrw.condition || "mixed"
      ).toLowerCase()}${tmrw.rain ? `, ${tmrw.rain} rain` : ""}).`
    : "";
  const wetNote =
    wettest && (wettest.rain_prob || 0) >= 40
      ? ` Wettest 7-day window: ${wettest.day} (${wettest.rain_prob}% rain chance).`
      : "";
  const p4 = `${action}${tmrwNote}${wetNote}`;

  return `${p1}\n\n${p2}\n\n${p3}\n\n${p4}`;
}

function answerRoleQuestionLocal(profileId, query, weatherData, extra, language, unit) {
  if (!weatherData) return "";
  const q = String(query || "").trim().toLowerCase();
  const city = weatherData.city || "your location";
  const temp = weatherData.temperature;
  const feels = weatherData.apparent_temperature ?? temp;
  const tempStr = formatTemp(temp, unit);
  const feelsStr = formatTemp(feels, unit);
  const cond = (weatherData.condition || "mixed conditions").toLowerCase();
  const hum = weatherData.humidity || "--";
  const wind = weatherData.wind || "--";
  const press = weatherData.pressure || "--";
  const vis = weatherData.visibility || "--";
  const aqi = weatherData.aqi;
  const aqiLabel = weatherData.aqi_label || "";
  const uv = weatherData.uv_index;
  const uvLabel = weatherData.uv_label || "";
  const sunrise = weatherData.sunrise || "--";
  const sunset = weatherData.sunset || "--";
  const hourly = (weatherData.hourly || []).slice(0, 12);
  const temps = hourly.map((h) => h.temp_c).filter((v) => v != null);
  const low12 = temps.length ? formatTempCompact(Math.min(...temps), unit) : formatTempCompact(temp, unit);
  const high12 = temps.length ? formatTempCompact(Math.max(...temps), unit) : formatTempCompact(temp, unit);
  const peakRainItem = hourly.reduce(
    (best, h) => ((h.rain_prob || 0) > (best.rain_prob || 0) ? h : best),
    { rain_prob: 0, time: "" }
  );
  const maxRain = peakRainItem.rain_prob || 0;
  const peakTime = peakRainItem.time || "";
  const tmrw = (weatherData.forecast || [])[1];
  const isStorm = /thunder|storm|hail/.test(cond);

  if (/^(hi+|hello+|hey+|yo|hola|namaste|good\s+(morning|afternoon|evening))[!.?]*$/.test(q)) {
    if (language === "ಕನ್ನಡ") {
      return `ನಮಸ್ಕಾರ! ನಾನು ${city} ಗಾಗಿ WeatherGPT (${profileId}). ಮಳೆ, ಉಡುಪು, ಗಾಳಿ, AQI, UV ಅಥವಾ ನಾಳೆಯ ಹವಾಮಾನದ ಬಗ್ಗೆ ಕೇಳಿ.`;
    }
    if (language === "हिंदी") {
      return `नमस्ते! मैं ${city} के लिए WeatherGPT (${profileId}) हूँ। बारिश, कपड़े, हवा, AQI, UV या कल के मौसम के बारे में पूछें।`;
    }
    return `Hey! I'm WeatherGPT in ${profileId} mode for ${city} (${tempStr}, ${cond}). Ask me anything specific — rain, outfits, commute, wind, visibility, AQI, UV, or tomorrow's forecast.`;
  }

  if (language === "ಕನ್ನಡ") {
    if (/(umbrella|rain|shower|wet|storm|ಮಳೆ|ಛತ್ರಿ)/.test(q)) {
      return `${city} ನಲ್ಲಿ ಮುಂದಿನ 12 ಗಂಟೆಗಳಲ್ಲಿ ಮಳೆ ಸಾಧ್ಯತೆ ಗರಿಷ್ಠ ${maxRain}%${
        peakTime && maxRain > 0 ? ` (${peakTime} ವೇಳೆಗೆ)` : ""
      }. ${maxRain >= 40 ? "ಛತ್ರಿ ತೆಗೆದುಕೊಂಡು ಹೋಗಿ." : "ಸದ್ಯಕ್ಕೆ ಛತ್ರಿ ಅಗತ್ಯವಿಲ್ಲ."}`;
    }
    if (/(wear|outfit|cloth|jacket|ಬಟ್ಟೆ|ಉಡುಪು)/.test(q)) {
      return `${city} ನಲ್ಲಿ ${tempStr} (ಅನುಭವ ${feelsStr}), ತೇವಾಂಶ ${hum}. ಆರಾಮದಾಯಕ ಬಟ್ಟೆ ಧರಿಸಿ; ಮುಂದಿನ 12 ಗಂಟೆಗಳಲ್ಲಿ ${low12}–${high12} ಇರಲಿದೆ.`;
    }
    if (/(aqi|air|run|exercise|ಗಾಳಿ ಗುಣಮಟ್ಟ)/.test(q)) {
      return `${city} ಗಾಳಿಯ ಗುಣಮಟ್ಟ ${aqi ?? "--"} AQI (${aqiLabel}). ${
        aqi != null && aqi > 100 ? "ಹೊರಗೆ ಹೆಚ್ಚು ಶ್ರಮದ ವ್ಯಾಯಾಮ ತಪ್ಪಿಸಿ." : "ಹೊರಗಿನ ಚಟುವಟಿಕೆಗೆ ಸೂಕ್ತ."
      }`;
    }
    return `${city} (${profileId}): ${tempStr}, ${cond}, ಮಳೆ ${maxRain}%, ಗಾಳಿ ${wind}, AQI ${aqi ?? "--"}.`;
  }

  if (language === "हिंदी") {
    if (/(umbrella|rain|shower|wet|storm|बारिश|छाता)/.test(q)) {
      return `${city} में अगले 12 घंटों में बारिश की संभावना अधिकतम ${maxRain}%${
        peakTime && maxRain > 0 ? ` (${peakTime} के आसपास)` : ""
      } है — ${maxRain >= 40 ? "छाता साथ रखें।" : "फ़िलहाल छाते की ज़रूरत नहीं।"}`;
    }
    if (/(wear|outfit|cloth|jacket|कपड़े)/.test(q)) {
      return `${city} में ${tempStr} (महसूस ${feelsStr}) और नमी ${hum} है। आरामदायक कपड़े पहनें; आगे ${low12}–${high12} रहने की उम्मीद है।`;
    }
    if (/(aqi|air|run|exercise|हवा की गुणवत्ता)/.test(q)) {
      return `${city} में वायु गुणवत्ता ${aqi ?? "--"} AQI (${aqiLabel}) है। ${
        aqi != null && aqi > 100 ? "बाहरी भारी गतिविधि सीमित रखें।" : "बाहरी गतिविधि के लिए ठीक है।"
      }`;
    }
    return `${city} (${profileId}): ${tempStr}, ${cond}, बारिश ${maxRain}%, हवा ${wind}, AQI ${aqi ?? "--"}।`;
  }

  if (/\b(80m|120m|upper|altitude|shear|cloud|ceiling|metar|taf|fly|flight|runway)\b/.test(q)) {
    const w80 = (extra?.hourly?.wind_speed_80m || []).find((v) => v != null);
    const w120 = (extra?.hourly?.wind_speed_120m || []).find((v) => v != null);
    const cloud = extra?.current?.cloud_cover;
    return `In ${city}, surface wind is ${wind}, visibility ${vis}, pressure ${press}, and cloud cover ${
      cloud != null ? `${cloud}%` : "--"
    }.${
      w80 != null || w120 != null
        ? ` Upper winds read ${w80 != null ? `${Math.round(w80)} km/h` : "--"} at 80m and ${
            w120 != null ? `${Math.round(w120)} km/h` : "--"
          } at 120m.`
        : ""
    }${profileId === "Aviation" ? " Prototype only — verify official METAR/TAF briefings." : ""}`;
  }

  if (/\b(wave|swell|boat|sail|fish|sea|ocean|coast|harbor|marine|shore|tide)\b/.test(q)) {
    const waveH = extra?.current?.wave_height;
    const waveP = extra?.current?.wave_period;
    const waveTxt =
      waveH != null
        ? `Coastal wave height near ${city} is ${waveH} m${waveP != null ? ` (${waveP}s period)` : ""}.`
        : `Wave height data is unavailable for ${city} (inland coordinate).`;
    return `${waveTxt} Wind ${wind}, visibility ${vis}, ${
      isStorm ? "thunderstorm hazard active — avoid open water." : `peak rain chance ${maxRain}%.`
    } Verify official marine forecasts before departing.`;
  }

  if (/\b(soil|irrigat\w*|crop\w*|farm\w*|field\w*|spray\w*|harvest\w*|plant\w*|agri\w*|moisture|evapotrans\w*)\b/.test(q)) {
    const soilM = extra?.current?.soil_moisture_0_to_1cm;
    const soilT = extra?.current?.soil_temperature_0cm;
    const soilTxt =
      soilM != null
        ? ` Surface soil moisture is ${soilM.toFixed(2)} m³/m³${soilT != null ? ` at ${formatTemp(soilT, unit)}` : ""}.`
        : "";
    return /\b(irrigat\w*|water\w*)\b/.test(q)
      ? `Peak rain chance in ${city} is ${maxRain}% over the next 12 hours — ${
          maxRain >= 50
            ? "consider delaying irrigation until rainfall is measured."
            : "dry outlook, so decide irrigation from actual soil moisture and crop stage."
        }${soilTxt}`
      : `Field conditions in ${city}: ${tempStr}, ${hum} humidity, ${wind} winds, and ${maxRain}% peak rain chance.${soilTxt} Confirm with local soil tests before spraying.`;
  }

  if (/\b(waterlog\w*|flood\w*|drain\w*|traffic|road\w*|urban|infra\w*|disrupt\w*|municipal|alert\w*|warning\w*)\b/.test(q)) {
    const risk = isStorm || maxRain >= 75 ? "High" : maxRain >= 45 ? "Moderate" : "Low";
    return `Urban waterlogging & disruption risk in ${city} is ${risk} (peak rain ${maxRain}%, wind ${wind}, visibility ${vis}). ${
      risk === "Low"
        ? "Normal drainage and road conditions expected."
        : "Monitor drainage corridors and evening commuter feeds closely."
    } Confirm flood-prone streets with official municipal GIS feeds.`;
  }

  if (/\b(umbrella|rain|shower|drizzle|wet|storm|precip|thunder)\b/.test(q)) {
    if (isStorm || maxRain >= 65) {
      return `Yes — carry an umbrella in ${city}. Rain/storm probability peaks at ${maxRain}% around ${peakTime || "the next 12 hours"} (${cond}).`;
    }
    if (maxRain >= 35) {
      return `A compact umbrella is a smart idea in ${city} — rain probability reaches ${maxRain}% near ${peakTime || "the coming hours"}.`;
    }
    return `No umbrella needed right now in ${city} — rain chance stays low (peak ${maxRain}% over the next 12 hours, currently ${cond}).`;
  }

  if (/\b(wear|outfit|cloth|jacket|coat|dress|shirt|sweater|hoodie|evening|cold|hot)\b/.test(q)) {
    let advice = "Light, breathable everyday layers suit the weather comfortably.";
    if (temp >= 30 || feels >= 30) {
      advice = "Go with light, breathable cotton or linen — humidity makes it feel noticeably warmer.";
    } else if (temp <= 15) {
      advice = "Wear a sweater or jacket over a warm base layer, especially after dark.";
    } else if (temp <= 21) {
      advice = "A light shirt with a thin jacket or overshirt keeps you comfortable.";
    }
    return `In ${city}, it's ${tempStr} (feels like ${feelsStr}, ${cond}, ${hum} humidity). ${advice} Next 12h range: ${low12}–${high12}.`;
  }

  if (/\b(commut\w*|travel\w*|drive|driving|ride|riding|bike|scooter|walk\w*|trip\w*|go out|outside)\b/.test(q)) {
    if (isStorm || maxRain >= 65) {
      return `Allow extra travel time in ${city} — wet roads and ${maxRain}% peak rain near ${peakTime}.`;
    }
    if (aqi != null && aqi > 100) {
      return `Roads look dry in ${city} (${maxRain}% rain, ${vis} visibility), but AQI is elevated at ${aqi} (${aqiLabel}) — keep car windows up or wear a mask on open rides.`;
    }
    return `Good commuting conditions in ${city}: ${cond}, ${vis} visibility, ${wind} winds, and ${maxRain}% peak rain chance.`;
  }

  if (/\b(aqi|air|pollut\w*|pm2|pm10|mask\w*|run|running|jog\w*|exercise|workout\w*|breath\w*)\b/.test(q)) {
    if (aqi == null) return `Air quality data is unavailable for ${city}.`;
    if (aqi <= 50) return `Air quality in ${city} is ${aqi} AQI (${aqiLabel || "Good"}) — great for running and outdoor workouts.`;
    if (aqi <= 100) return `Air quality in ${city} is ${aqi} AQI (${aqiLabel || "Moderate"}) — fine for most people, pace prolonged outdoor exertion.`;
    return `Air quality in ${city} is elevated at ${aqi} AQI (${aqiLabel || "Sensitive"}). Limit strenuous outdoor exercise or wear a mask.`;
  }

  if (/\b(uv|sun|sunscreen|spf|burn|tan)\b/.test(q)) {
    if (uv == null) return `UV data is unavailable for ${city}.`;
    return `UV index in ${city} is ${uv} (${uvLabel}). ${
      uv <= 2 ? "Minimal protection needed right now." : uv <= 5 ? "Use SPF 30+ and sunglasses midday." : "Prioritize shade, eyewear, and SPF 30+ reapplication."
    }`;
  }

  if (/\b(wind\w*|breeze|gust\w*|visib\w*|fog\w*|haze|hazy|pressur\w*|baromet\w*)\b/.test(q)) {
    return `In ${city}, winds are ${wind}, visibility is ${vis}, and pressure is ${press} (${cond}).`;
  }

  if (/\b(sunrise|sunset|daylight|dark|dawn|dusk)\b/.test(q)) {
    return `Today in ${city}, sunrise is ${sunrise} and sunset is ${sunset}.`;
  }

  if (/\b(tomorrow|next\s+day|week|7-day|forecast|weekend)\b/.test(q) && tmrw) {
    return `Tomorrow (${tmrw.day}) in ${city}: ${(tmrw.condition || "mixed").toLowerCase()}, ${formatTempCompact(
      tmrw.min_c,
      unit
    )}–${formatTempCompact(tmrw.max_c, unit)}${tmrw.rain ? `, ${tmrw.rain} rain chance` : ""}.`;
  }

  return `Live ${city} telemetry: ${tempStr} (feels like ${feelsStr}), ${cond}, ${hum} humidity, ${wind} wind, ${maxRain}% rain chance, ${
    aqi != null ? `${aqi} AQI` : "AQI N/A"
  }. Ask specifically about rain/umbrella, outfits, commute, wind, visibility, AQI, UV, soil/waves, or tomorrow's forecast.`;
}

async function fetchRoleExtraDirect(roleId, lat, lon) {
  try {
    if (roleId === "Agriculture") {
      const res = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=soil_moisture_0_to_1cm,soil_temperature_0cm&hourly=evapotranspiration,precipitation&forecast_days=1&timezone=auto`,
        { signal: AbortSignal.timeout(6000) }
      );
      return res.ok ? await res.json() : null;
    }
    if (roleId === "Marine & Coastal") {
      const res = await fetch(
        `https://marine-api.open-meteo.com/v1/marine?latitude=${lat}&longitude=${lon}&current=wave_height,wave_direction,wave_period&forecast_days=1&timezone=auto`,
        { signal: AbortSignal.timeout(6000) }
      );
      if (!res.ok) return null;
      const data = await res.json();
      return data.error ? null : data;
    }
    if (roleId === "Aviation") {
      const res = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=wind_speed_10m,wind_direction_10m,visibility,cloud_cover&hourly=wind_speed_80m,wind_speed_120m,visibility&forecast_days=1&timezone=auto`,
        { signal: AbortSignal.timeout(6000) }
      );
      return res.ok ? await res.json() : null;
    }
  } catch {
    return null;
  }
  return null;
}

function statusPillStyle(level) {
  if (level === "Caution") return "bg-rose-500/20 text-rose-200 border-rose-400/35";
  if (level === "Monitor") return "bg-amber-500/20 text-amber-200 border-amber-400/35";
  return "bg-emerald-500/20 text-emerald-200 border-emerald-400/35";
}

export default function AdvisoriesView({
  weatherData,
  unit = "C",
  language = "English",
  activeAlerts = [],
}) {
  const [selectedRole, setSelectedRole] = useState("General");
  const [extraData, setExtraData] = useState(null);
  const [advisoryText, setAdvisoryText] = useState("");
  const [advisorySource, setAdvisorySource] = useState("telemetry");
  const [loadedKey, setLoadedKey] = useState("");
  const [question, setQuestion] = useState("");
  const [qaMessages, setQaMessages] = useState([]);
  const [qaLoading, setQaLoading] = useState(false);
  const chatEndRef = useRef(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [qaMessages, qaLoading]);

  const profile = useMemo(
    () => PROFILES.find((p) => p.id === selectedRole) || PROFILES[0],
    [selectedRole]
  );

  const requestKey = weatherData
    ? `${selectedRole}|${weatherData.city}|${weatherData.local_time_iso || ""}|${language}|${unit}`
    : "";
  const advisoryLoading = Boolean(requestKey) && loadedKey !== requestKey;

  useEffect(() => {
    if (!weatherData || !requestKey) return;
    let cancelled = false;
    const roleId = selectedRole;
    const wData = weatherData;
    const lang = language;
    const u = unit;

    const run = async () => {
      let roleExtra = null;
      let reply = null;
      let src = "telemetry";

      try {
        const res = await fetch(`${API_BASE_URL}/chat-role`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            city: wData.city,
            role: roleId,
            language: lang,
            weather_context: wData,
            message: `Provide a comprehensive, multi-aspect ${roleId} regional weather briefing for ${wData.city} covering current atmosphere, remaining-day trajectory, wind, AQI, UV, daylight, tomorrow/7-day outlook, and practical precautions.`,
          }),
          signal: AbortSignal.timeout(15000),
        });
        if (res.ok) {
          const json = await res.json();
          if (!json.error) {
            roleExtra = json.extra_data || null;
            reply = json.reply || null;
            src = json.source === "groq" ? "ai" : "telemetry";
          }
        }
      } catch {
        // Backend offline — fall through to direct Open-Meteo supplementary telemetry
      }

      if (
        !roleExtra &&
        (roleId === "Agriculture" || roleId === "Marine & Coastal" || roleId === "Aviation")
      ) {
        roleExtra = await fetchRoleExtraDirect(roleId, wData.lat, wData.lon);
      }

      if (cancelled) return;
      setExtraData(roleExtra);
      setAdvisoryText(reply || buildDeepLocalAdvisory(roleId, wData, roleExtra, lang, u));
      setAdvisorySource(reply ? src : "telemetry");
      setQaMessages([]);
      setLoadedKey(requestKey);
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [requestKey, selectedRole, weatherData, language, unit]);

  const handleAsk = async (promptText) => {
    const q = (promptText || question).trim();
    if (!q || !weatherData || qaLoading) return;
    setQuestion("");
    setQaMessages((prev) => [...prev, { role: "user", text: q }]);
    setQaLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/chat-role`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          city: weatherData.city,
          role: selectedRole,
          language,
          weather_context: weatherData,
          is_followup: true,
          message: q,
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.reply) {
          setQaMessages((prev) => [
            ...prev,
            {
              role: "assistant",
              text: json.reply,
              source: json.source === "groq" ? "ai" : "telemetry",
            },
          ]);
          return;
        }
      }
      throw new Error("Role Q&A fallback");
    } catch {
      const localReply = answerRoleQuestionLocal(
        selectedRole,
        q,
        weatherData,
        extraData,
        language,
        unit
      );
      setQaMessages((prev) => [
        ...prev,
        { role: "assistant", text: localReply, source: "telemetry" },
      ]);
    } finally {
      setQaLoading(false);
    }
  };

  const advisoryParagraphs = useMemo(
    () =>
      (advisoryText || "")
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean),
    [advisoryText]
  );

  if (!weatherData) {
    return (
      <div className="panel rounded-2xl p-10 text-center w-full min-h-[calc(100vh-140px)] flex flex-col items-center justify-center">
        <ShieldCheck className="w-10 h-10 text-slate-400 mb-3" strokeWidth={1.6} />
        <p className="text-base font-semibold text-white">No city selected</p>
        <p className="text-xs text-slate-300 mt-1 max-w-sm">
          Search for a city in the command bar above to activate full regional weather advisories across all 5 operational profiles.
        </p>
      </div>
    );
  }

  const hourly = (weatherData.hourly || []).slice(0, 12);
  const maxRain12h = Math.max(0, ...hourly.map((h) => h.rain_prob || 0));
  const peakRainItem = hourly.reduce(
    (best, h) => ((h.rain_prob || 0) > (best.rain_prob || 0) ? h : best),
    { rain_prob: 0, time: "Now" }
  );
  const hourlyTemps = hourly.map((h) => h.temp_c).filter((v) => v != null);
  const min12h = hourlyTemps.length ? Math.min(...hourlyTemps) : weatherData.temperature;
  const max12h = hourlyTemps.length ? Math.max(...hourlyTemps) : weatherData.temperature;
  const windVal = parseWindSpeed(weatherData.wind);
  const visKm = parseVisibilityKm(weatherData.visibility);
  const condLower = (weatherData.condition || "").toLowerCase();
  const isStorm = /thunder|storm|hail/.test(condLower);

  const forecast = (weatherData.forecast || []).slice(0, 7);
  const weekMin = forecast.length
    ? Math.min(...forecast.map((d) => d.min_c ?? 0))
    : 0;
  const weekMax = forecast.length
    ? Math.max(...forecast.map((d) => d.max_c ?? 30))
    : 30;
  const weekSpan = Math.max(1, weekMax - weekMin);

  const metricCards = (() => {
    if (selectedRole === "Agriculture") {
      const soilM = extraData?.current?.soil_moisture_0_to_1cm;
      const soilT = extraData?.current?.soil_temperature_0cm;
      const et0 = (extraData?.hourly?.evapotranspiration || []).find((v) => v != null);
      const suitability =
        maxRain12h >= 60 ? "Delay field work" : maxRain12h >= 35 ? "Plan around rain" : "Favorable";
      return [
        { label: "Temperature", value: formatTemp(weatherData.temperature, unit), sub: `Feels ${formatTempCompact(weatherData.apparent_temperature, unit)}`, icon: Thermometer, tint: "text-amber-300" },
        { label: "12h Rain Chance", value: `${maxRain12h}%`, sub: maxRain12h > 0 ? `Peak ${peakRainItem.time}` : "Dry window", icon: CloudRain, tint: "text-sky-400" },
        { label: "Humidity", value: weatherData.humidity, sub: "Air moisture", icon: Droplets, tint: "text-sky-300" },
        { label: "Wind", value: weatherData.wind, sub: windVal >= 25 ? "Gusty / drift risk" : "Manageable", icon: Wind, tint: "text-teal-300" },
        { label: "Soil Moisture", value: soilM != null ? `${soilM.toFixed(2)} m³/m³` : "N/A", sub: "0–1 cm depth", icon: Sprout, tint: "text-emerald-400" },
        { label: "Soil Temp (0cm)", value: soilT != null ? formatTemp(soilT, unit) : "N/A", sub: "Surface layer", icon: Thermometer, tint: "text-orange-300" },
        { label: "Evapotranspiration", value: et0 != null ? `${et0.toFixed(2)} mm` : "N/A", sub: "Hourly water loss", icon: Droplets, tint: "text-cyan-300" },
        { label: "Field Suitability", value: suitability, sub: "Next 12h outlook", icon: ShieldCheck, tint: maxRain12h >= 60 ? "text-amber-300" : "text-emerald-400" },
      ];
    }

    if (selectedRole === "Marine & Coastal") {
      const mCurr = extraData?.current || {};
      const waveH = mCurr.wave_height;
      const waveP = mCurr.wave_period;
      const waveDir = mCurr.wave_direction;
      return [
        { label: "Wind", value: weatherData.wind, sub: windVal >= 30 ? "Rough gusts" : "Light–moderate", icon: Wind, tint: "text-cyan-300" },
        { label: "Wave Height", value: waveH != null ? `${waveH} m` : "Inland / N/A", sub: waveH != null ? "Significant swell" : "No marine grid", icon: Waves, tint: "text-sky-400" },
        { label: "Wave Period", value: waveP != null ? `${waveP} s` : "N/A", sub: "Peak interval", icon: Gauge, tint: "text-indigo-300" },
        { label: "Wave Direction", value: waveDir != null ? `${Math.round(waveDir)}°` : "N/A", sub: "Swell bearing", icon: Compass, tint: "text-teal-300" },
        { label: "Visibility", value: weatherData.visibility, sub: visKm != null && visKm < 5 ? "Reduced" : "Clear horizon", icon: Eye, tint: "text-slate-200" },
        { label: "Storm Risk", value: isStorm ? "Elevated" : maxRain12h >= 60 ? "Showers" : "Low", sub: isStorm ? "Avoid open water" : "No lightning flag", icon: AlertTriangle, tint: isStorm ? "text-rose-400" : "text-emerald-400" },
        { label: "Rain Chance (12h)", value: `${maxRain12h}%`, sub: maxRain12h > 0 ? `Peak ${peakRainItem.time}` : "Dry outlook", icon: CloudRain, tint: "text-sky-300" },
        { label: "Pressure", value: weatherData.pressure, sub: "Barometric baseline", icon: Gauge, tint: "text-slate-200" },
      ];
    }

    if (selectedRole === "Aviation") {
      const w80 = (extraData?.hourly?.wind_speed_80m || []).find((v) => v != null);
      const w120 = (extraData?.hourly?.wind_speed_120m || []).find((v) => v != null);
      const cloud = extraData?.current?.cloud_cover;
      return [
        { label: "Surface Wind", value: weatherData.wind, sub: "10m AGL reference", icon: Wind, tint: "text-indigo-300" },
        { label: "Wind at 80m", value: w80 != null ? `${Math.round(w80)} km/h` : "N/A", sub: "Low-level shear ref", icon: Wind, tint: "text-sky-300" },
        { label: "Wind at 120m", value: w120 != null ? `${Math.round(w120)} km/h` : "N/A", sub: "Upper model layer", icon: Wind, tint: "text-cyan-300" },
        { label: "Visibility", value: weatherData.visibility, sub: visKm != null && visKm >= 8 ? "Good horizontal" : "Monitor closely", icon: Eye, tint: "text-slate-100" },
        { label: "Cloud Cover", value: cloud != null ? `${cloud}%` : "N/A", sub: weatherData.condition, icon: Cloud, tint: "text-slate-300" },
        { label: "Precipitation", value: `${maxRain12h}%`, sub: maxRain12h > 0 ? `Peak ${peakRainItem.time}` : "Dry next 12h", icon: CloudRain, tint: "text-sky-400" },
        { label: "Thunderstorms", value: isStorm ? "Active / Likely" : "None reported", sub: isStorm ? "Convective risk" : "Stable column", icon: AlertTriangle, tint: isStorm ? "text-rose-400" : "text-emerald-400" },
        { label: "Pressure (QNH ref)", value: weatherData.pressure, sub: "Not certified QNH", icon: Gauge, tint: "text-amber-200" },
      ];
    }

    if (selectedRole === "Smart City") {
      const risk = isStorm || maxRain12h >= 75 ? "High" : maxRain12h >= 45 ? "Moderate" : "Low";
      const precipTotal = (extraData?.hourly?.precipitation || [])
        .slice(0, 12)
        .reduce((acc, v) => acc + (Number(v) || 0), 0);
      return [
        { label: "Rain Chance (12h)", value: `${maxRain12h}%`, sub: maxRain12h > 0 ? `Peak ${peakRainItem.time}` : "Low rain threat", icon: CloudRain, tint: "text-sky-400" },
        { label: "Waterlogging Risk", value: risk, sub: "Verify GIS feeds", icon: AlertTriangle, tint: risk === "High" ? "text-rose-400" : risk === "Moderate" ? "text-amber-300" : "text-emerald-400" },
        { label: "Rainfall Intensity", value: precipTotal > 0 ? `${precipTotal.toFixed(1)} mm` : "Trace / Low", sub: "12h cumulative", icon: Droplets, tint: "text-sky-300" },
        { label: "Active Alerts", value: `${activeAlerts.length}`, sub: activeAlerts.length > 0 ? "Actionable advisories" : "All clear", icon: ShieldCheck, tint: activeAlerts.length > 0 ? "text-amber-300" : "text-emerald-400" },
        { label: "Wind Impact", value: weatherData.wind, sub: windVal >= 30 ? "Branch/signage risk" : "Normal flow", icon: Wind, tint: "text-teal-300" },
        { label: "Visibility", value: weatherData.visibility, sub: "Roadway clarity", icon: Eye, tint: "text-slate-200" },
        { label: "Air Quality", value: weatherData.aqi != null ? `${weatherData.aqi} ${weatherData.aqi_label}` : "N/A", sub: weatherData.pm2_5 != null ? `PM2.5 ${weatherData.pm2_5}` : "EPA US scale", icon: Building2, tint: weatherData.aqi > 100 ? "text-orange-400" : "text-emerald-400" },
        { label: "Temperature", value: formatTemp(weatherData.temperature, unit), sub: `Range ${formatTempCompact(min12h, unit)}–${formatTempCompact(max12h, unit)}`, icon: Thermometer, tint: "text-amber-200" },
      ];
    }

    return [
      { label: "Temperature", value: formatTemp(weatherData.temperature, unit), sub: `12h ${formatTempCompact(min12h, unit)}–${formatTempCompact(max12h, unit)}`, icon: Thermometer, tint: "text-amber-300" },
      { label: "Feels Like", value: formatTemp(weatherData.apparent_temperature, unit), sub: "Apparent comfort", icon: Thermometer, tint: "text-orange-300" },
      { label: "Rain Chance (12h)", value: `${maxRain12h}%`, sub: maxRain12h > 0 ? `Peak ${peakRainItem.time}` : "Dry next 12h", icon: CloudRain, tint: "text-sky-400" },
      { label: "Wind", value: weatherData.wind, sub: windVal >= 25 ? "Breezy gusts" : "Light breeze", icon: Wind, tint: "text-teal-300" },
      { label: "Humidity", value: weatherData.humidity, sub: "Relative moisture", icon: Droplets, tint: "text-sky-300" },
      { label: "Visibility", value: weatherData.visibility, sub: visKm != null && visKm < 5 ? "Hazy / fog" : "Clear sightline", icon: Eye, tint: "text-slate-200" },
      { label: "UV Index", value: `${weatherData.uv_index} ${weatherData.uv_label}`, sub: "Scale 0–12+", icon: Info, tint: "text-amber-200" },
      { label: "Air Quality", value: weatherData.aqi != null ? `${weatherData.aqi} ${weatherData.aqi_label}` : "N/A", sub: weatherData.pm2_5 != null ? `PM2.5 ${weatherData.pm2_5} µg/m³` : "EPA US scale", icon: ShieldCheck, tint: weatherData.aqi > 100 ? "text-orange-400" : "text-emerald-400" },
    ];
  })();

  const readinessChecks = (() => {
    const rainLevel = maxRain12h >= 65 ? "Caution" : maxRain12h >= 35 ? "Monitor" : "Favorable";
    const windLevel = windVal >= 35 ? "Caution" : windVal >= 20 ? "Monitor" : "Favorable";
    const aqiLevel =
      weatherData.aqi == null
        ? "Monitor"
        : weatherData.aqi > 150
        ? "Caution"
        : weatherData.aqi > 100
        ? "Monitor"
        : "Favorable";
    const visLevel =
      visKm != null && visKm < 3 ? "Caution" : visKm != null && visKm < 8 ? "Monitor" : "Favorable";

    if (selectedRole === "Agriculture") {
      return [
        { title: "Outdoor Field Work", status: isStorm ? "Caution" : rainLevel, note: maxRain12h >= 50 ? `Peak ${maxRain12h}% rain near ${peakRainItem.time}.` : "Low interruption risk for next 12h." },
        { title: "Spray / Wind Drift", status: windVal >= 22 ? "Caution" : windVal >= 14 ? "Monitor" : "Favorable", note: `Current wind ${weatherData.wind}.` },
        { title: "Irrigation Window", status: maxRain12h >= 55 ? "Monitor" : "Favorable", note: maxRain12h >= 55 ? "Check rain volume before irrigating." : "Weigh soil moisture & crop stage." },
        { title: "Disease Humidity Check", status: parseInt(weatherData.humidity, 10) >= 80 ? "Monitor" : "Favorable", note: `Humidity reading ${weatherData.humidity}.` },
      ];
    }
    if (selectedRole === "Marine & Coastal") {
      return [
        { title: "Coastal Wind Exposure", status: windVal >= 30 ? "Caution" : windVal >= 18 ? "Monitor" : "Favorable", note: `Winds at ${weatherData.wind}.` },
        { title: "Thunderstorm / Squalls", status: isStorm ? "Caution" : maxRain12h >= 60 ? "Monitor" : "Favorable", note: isStorm ? "Active convective risk detected." : `Peak shower chance ${maxRain12h}%.` },
        { title: "Horizon Visibility", status: visLevel, note: `Reported visibility ${weatherData.visibility}.` },
        { title: "Barometric Stability", status: parseInt(weatherData.pressure, 10) < 1005 ? "Monitor" : "Favorable", note: `Surface pressure ${weatherData.pressure}.` },
      ];
    }
    if (selectedRole === "Aviation") {
      return [
        { title: "Surface Wind & Gusts", status: windLevel, note: `10m wind ${weatherData.wind}.` },
        { title: "Visibility Margin", status: visLevel, note: `Horizontal visibility ${weatherData.visibility}.` },
        { title: "Convective / Storm Risk", status: isStorm ? "Caution" : maxRain12h >= 60 ? "Monitor" : "Favorable", note: isStorm ? "Lightning/turbulence caution." : `Rain probability ${maxRain12h}%.` },
        { title: "Official Briefing Status", status: "Monitor", note: "Cross-check official METAR / TAF." },
      ];
    }
    if (selectedRole === "Smart City") {
      return [
        { title: "Drainage & Waterlogging", status: isStorm || maxRain12h >= 75 ? "Caution" : maxRain12h >= 45 ? "Monitor" : "Favorable", note: `12h rain peak ${maxRain12h}%.` },
        { title: "Transit & Commute Flow", status: isStorm || (visKm != null && visKm < 4) ? "Caution" : maxRain12h >= 50 ? "Monitor" : "Favorable", note: `Visibility ${weatherData.visibility}, wind ${weatherData.wind}.` },
        { title: "Active System Alerts", status: activeAlerts.length > 0 ? "Monitor" : "Favorable", note: `${activeAlerts.length} active alert${activeAlerts.length === 1 ? "" : "s"} tracked.` },
        { title: "Urban Air Quality", status: aqiLevel, note: weatherData.aqi != null ? `${weatherData.aqi} AQI (${weatherData.aqi_label}).` : "AQI unavailable." },
      ];
    }
    return [
      { title: "Rain & Commute", status: rainLevel, note: maxRain12h >= 35 ? `Carry umbrella — ${maxRain12h}% near ${peakRainItem.time}.` : `Low rain chance (peak ${maxRain12h}%).` },
      { title: "Wind Comfort", status: windLevel, note: `Steady ${weatherData.wind} winds.` },
      { title: "Air Quality & Health", status: aqiLevel, note: weatherData.aqi != null ? `${weatherData.aqi} AQI (${weatherData.aqi_label}).` : "AQI unavailable." },
      { title: "UV & Visibility", status: weatherData.uv_index >= 6 ? "Caution" : weatherData.uv_index >= 3 ? "Monitor" : "Favorable", note: `UV ${weatherData.uv_index} (${weatherData.uv_label}) · Vis ${weatherData.visibility}.` },
    ];
  })();

  const ProfileIcon = profile.icon;

  return (
    <div className="min-h-[calc(100vh-134px)] flex flex-col gap-4 w-full">
      {/* Row 1: Page Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-white/[0.06] border border-white/[0.12] flex items-center justify-center shrink-0">
            <WeatherIcon
              condition={weatherData.condition}
              isDay={weatherData.is_day}
              className="w-5 h-5"
            />
          </div>
          <div className="min-w-0">
            <h2 className="text-xl font-semibold tracking-[-0.02em] text-white truncate">
              Role-Based Weather Advisories · {weatherData.city}
              {weatherData.country &&
              weatherData.country.toLowerCase() !== weatherData.city.toLowerCase()
                ? `, ${weatherData.country}`
                : ""}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Single unified Weather Intelligence Engine tailored across 5 operational & everyday profiles
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-200 tabular-nums shrink-0">
          <span className="px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/[0.1]">
            {weatherData.condition} · {formatTemp(weatherData.temperature, unit)}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/[0.1]">
            {weatherData.time}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-white/[0.05] border border-white/[0.1] text-sky-200">
            {language}
          </span>
        </div>
      </div>

      {/* Row 2: 5 Profile Selector Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {PROFILES.map((p) => {
          const PIcon = p.icon;
          const active = selectedRole === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedRole(p.id)}
              className={`panel relative overflow-hidden rounded-2xl p-3.5 text-left transition-all cursor-pointer flex flex-col justify-between min-h-[96px] ${
                active
                  ? p.activeBg
                  : "hover:bg-white/[0.07] hover:border-white/[0.2]"
              }`}
            >
              {active && (
                <span className={`absolute top-0 inset-x-0 h-[2.5px] ${p.barColor}`} />
              )}
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <PIcon
                    className={`w-4 h-4 shrink-0 ${active ? p.accent : "text-slate-300"}`}
                    strokeWidth={1.9}
                  />
                  <span
                    className={`text-[13px] font-semibold truncate ${
                      active ? "text-white" : "text-slate-200"
                    }`}
                  >
                    {p.short}
                  </span>
                </div>
                {active && (
                  <span
                    className={`text-[9px] uppercase tracking-[0.06em] font-semibold px-1.5 py-0.5 rounded-md border shrink-0 ${p.badgeClass}`}
                  >
                    Active
                  </span>
                )}
              </div>
              <p
                className={`text-[11px] leading-snug line-clamp-2 ${
                  active ? "text-slate-100/95" : "text-slate-300/80"
                }`}
              >
                {p.description}
              </p>
            </button>
          );
        })}
      </div>

      {/* Row 3: Profile Disclaimer Banner */}
      {profile.disclaimer && (
        <div
          className={`rounded-2xl px-4 py-2.5 border text-xs flex items-start gap-2.5 ${
            profile.id === "Aviation"
              ? "bg-amber-500/[0.14] border-amber-400/45 text-amber-100"
              : "bg-white/[0.04] border-white/[0.12] text-slate-200"
          }`}
        >
          <AlertTriangle
            className={`w-4 h-4 shrink-0 mt-0.5 ${
              profile.id === "Aviation" ? "text-amber-300" : "text-slate-300"
            }`}
            strokeWidth={1.9}
          />
          <span className="leading-relaxed">{profile.disclaimer}</span>
        </div>
      )}

      {/* Row 4: Full-Height Aligned Main Split */}
      <div className="grid grid-cols-12 gap-4 items-stretch flex-1">
        {/* LEFT COLUMN (7 cols): Telemetry + 12h Outlook + Readiness + 7-Day Trend */}
        <div className="col-span-12 xl:col-span-7 flex flex-col gap-4 min-w-0">
          {/* Role-Specific Telemetry Grid (2x4) */}
          <section className="panel rounded-2xl p-5 flex flex-col">
            <div className="flex items-center justify-between mb-3.5">
              <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-white">
                <ProfileIcon className={`w-4 h-4 ${profile.accent}`} strokeWidth={1.9} />
                {profile.label} Telemetry
              </span>
              <span className="text-[11px] text-slate-300 tabular-nums">
                {weatherData.lat != null && weatherData.lon != null
                  ? `${Number(weatherData.lat).toFixed(2)}°, ${Number(weatherData.lon).toFixed(2)}°`
                  : weatherData.condition}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {metricCards.map((m) => {
                const MIcon = m.icon;
                return (
                  <div
                    key={m.label}
                    className="rounded-xl bg-white/[0.04] border border-white/[0.09] hover:border-white/[0.18] transition-colors p-3.5 flex flex-col justify-between min-h-[96px]"
                  >
                    <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.06em] text-slate-300 font-semibold">
                      <MIcon className={`w-3.5 h-3.5 shrink-0 ${m.tint}`} strokeWidth={1.85} />
                      <span className="truncate">{m.label}</span>
                    </span>
                    <div className="mt-2">
                      <p className="text-[17px] font-semibold text-white tabular-nums leading-tight">
                        {m.value}
                      </p>
                      <p className="text-[10.5px] text-slate-400 mt-1 truncate">{m.sub}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Next 12-Hour Regional Trajectory */}
          <section className="panel rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
              <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-white">
                <Clock className="w-4 h-4 text-sky-300" strokeWidth={1.85} />
                Next 12-Hour Trajectory
              </span>
              <div className="flex items-center gap-3 text-[11px] text-slate-300 tabular-nums">
                <span>
                  Range <strong className="text-white">{formatTempCompact(min12h, unit)}–{formatTempCompact(max12h, unit)}</strong>
                </span>
                <span>
                  Peak rain <strong className={maxRain12h >= 40 ? "text-sky-300" : "text-white"}>{maxRain12h}%</strong>
                  {maxRain12h > 0 ? ` (${peakRainItem.time})` : ""}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-6 sm:grid-cols-12 gap-2">
              {hourly.map((h, idx) => {
                const isPeakRain = maxRain12h >= 25 && (h.rain_prob || 0) === maxRain12h;
                return (
                  <div
                    key={`${h.time}-${idx}`}
                    className={`rounded-xl px-1.5 py-2.5 flex flex-col items-center justify-between gap-1.5 border ${
                      idx === 0
                        ? "bg-white/[0.09] border-white/[0.22]"
                        : isPeakRain
                        ? "bg-sky-500/[0.12] border-sky-300/40"
                        : "bg-white/[0.025] border-white/[0.07]"
                    }`}
                  >
                    <span className={`text-[10px] font-medium tabular-nums ${idx === 0 ? "text-white" : "text-slate-300"}`}>
                      {h.time}
                    </span>
                    <WeatherIcon
                      condition={h.condition}
                      isDay={h.is_day}
                      className="w-4 h-4"
                    />
                    <span className="text-xs font-semibold text-white tabular-nums">
                      {formatTempCompact(h.temp_c, unit)}
                    </span>
                    <div className="w-full h-1 rounded-full bg-white/[0.08] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-sky-400"
                        style={{ width: `${Math.max(4, Math.min(100, h.rain_prob || 0))}%` }}
                      />
                    </div>
                    <span className={`text-[9.5px] tabular-nums ${h.rain_prob >= 30 ? "text-sky-300 font-medium" : "text-slate-400"}`}>
                      {h.rain_prob || 0}%
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Bottom Balanced Row: Operational Readiness + 7-Day Regional Trend */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1">
            {/* Operational Readiness Checks */}
            <section className="panel rounded-2xl p-5 flex flex-col">
              <div className="flex items-center justify-between mb-3.5">
                <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-white">
                  <Activity className={`w-4 h-4 ${profile.accent}`} strokeWidth={1.85} />
                  Operational Readiness
                </span>
                <span className="text-[10.5px] text-slate-400">{profile.short} checks</span>
              </div>

              <div className="flex flex-col gap-2.5 flex-1 justify-between">
                {readinessChecks.map((item) => (
                  <div
                    key={item.title}
                    className="rounded-xl bg-white/[0.035] border border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        {item.title}
                      </p>
                      <p className="text-[11px] text-slate-300/90 mt-0.5 leading-snug">
                        {item.note}
                      </p>
                    </div>
                    <span
                      className={`text-[10px] font-semibold uppercase tracking-[0.05em] px-2 py-0.5 rounded-full border shrink-0 ${statusPillStyle(
                        item.status
                      )}`}
                    >
                      {item.status}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* 7-Day Regional Outlook */}
            <section className="panel rounded-2xl p-5 flex flex-col">
              <div className="flex items-center justify-between mb-3.5">
                <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-white">
                  <CalendarDays className="w-4 h-4 text-amber-300" strokeWidth={1.85} />
                  7-Day Regional Outlook
                </span>
                <span className="text-[10.5px] text-slate-400 tabular-nums">
                  {formatTempCompact(weekMin, unit)} – {formatTempCompact(weekMax, unit)}
                </span>
              </div>

              <div className="flex flex-col gap-2 flex-1 justify-between">
                {forecast.map((d, idx) => {
                  const leftPct = (((d.min_c ?? weekMin) - weekMin) / weekSpan) * 100;
                  const widthPct = Math.max(
                    8,
                    (((d.max_c ?? weekMax) - (d.min_c ?? weekMin)) / weekSpan) * 100
                  );
                  return (
                    <div
                      key={`${d.day}-${idx}`}
                      className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs ${
                        idx === 0 ? "bg-white/[0.06] border border-white/[0.1]" : ""
                      }`}
                    >
                      <span className="w-11 font-medium text-slate-200 shrink-0">
                        {idx === 0 ? "Today" : d.day}
                      </span>
                      <WeatherIcon condition={d.condition} isDay={1} className="w-4 h-4 shrink-0" />
                      <span className="w-9 text-[10.5px] text-sky-300 tabular-nums text-right shrink-0">
                        {d.rain_prob >= 15 ? `${d.rain_prob}%` : ""}
                      </span>
                      <span className="w-7 text-[11px] text-slate-300 tabular-nums text-right shrink-0">
                        {formatTempCompact(d.min_c, unit)}
                      </span>
                      <div className="flex-1 h-1.5 rounded-full bg-white/[0.08] relative overflow-hidden">
                        <div
                          className="absolute inset-y-0 rounded-full bg-gradient-to-r from-sky-400 via-amber-300 to-orange-400"
                          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        />
                      </div>
                      <span className="w-7 text-[11px] font-semibold text-white tabular-nums shrink-0">
                        {formatTempCompact(d.max_c, unit)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>

        {/* RIGHT COLUMN (5 cols): Deep Regional Intelligence Briefing + Q&A */}
        <section className="col-span-12 xl:col-span-5 panel rounded-2xl p-5 flex flex-col justify-between gap-4 min-w-0">
          <div className="space-y-4 flex-1 flex flex-col min-h-0">
            {/* Briefing Header */}
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.09]">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-4 h-4 text-amber-300 shrink-0" strokeWidth={1.9} />
                <div className="min-w-0">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-white truncate">
                    Unified Intelligence Briefing
                  </h3>
                  <p className="text-[11px] text-slate-400 truncate">
                    Full regional weather synthesis · {profile.label}
                  </p>
                </div>
              </div>
              <span
                className={`text-[10px] font-semibold uppercase tracking-[0.05em] px-2 py-0.5 rounded-full border shrink-0 ${
                  advisorySource === "ai"
                    ? "bg-sky-500/20 text-sky-200 border-sky-400/35"
                    : "bg-white/[0.06] text-slate-200 border-white/[0.14]"
                }`}
              >
                {advisoryLoading ? "Syncing..." : advisorySource === "ai" ? "Live AI" : "Telemetry"}
              </span>
            </div>

            {/* Deep Multi-Paragraph Narrative */}
            <div className="space-y-3 overflow-y-auto pr-1 flex-1">
              {advisoryLoading ? (
                <div className="flex flex-col items-center justify-center gap-2.5 text-xs text-slate-300 py-10">
                  <span className="w-5 h-5 border-2 border-sky-300 border-t-transparent rounded-full animate-spin" />
                  <span>Synthesizing deep regional briefing for {weatherData.city}...</span>
                </div>
              ) : (
                advisoryParagraphs.map((para, idx) => (
                  <p
                    key={idx}
                    className={`text-[13.5px] leading-[1.68] ${
                      idx === 0 ? "text-white" : "text-slate-200/95"
                    }`}
                  >
                    {para}
                  </p>
                ))
              )}

              {/* Compact Regional Context Strip (always synced with dashboard tiles) */}
              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <div className="rounded-xl bg-white/[0.035] border border-white/[0.08] p-3">
                  <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.06em] font-semibold text-amber-300">
                    <Sunrise className="w-3.5 h-3.5" />
                    Daylight Cycle
                  </span>
                  <div className="flex items-center justify-between text-xs text-white tabular-nums mt-1.5">
                    <span>{weatherData.sunrise || "--"}</span>
                    <span className="text-slate-400 text-[10px]">to</span>
                    <span className="flex items-center gap-1">
                      <Sunset className="w-3 h-3 text-orange-300" />
                      {weatherData.sunset || "--"}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl bg-white/[0.035] border border-white/[0.08] p-3">
                  <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.06em] font-semibold text-sky-300">
                    <Gauge className="w-3.5 h-3.5" />
                    Pressure & Air
                  </span>
                  <p className="text-xs text-white tabular-nums mt-1.5 truncate">
                    {weatherData.pressure} ·{" "}
                    {weatherData.aqi != null ? `${weatherData.aqi} AQI` : "AQI N/A"}
                  </p>
                </div>
              </div>

              {(qaMessages.length > 0 || qaLoading) && (
                <div className="pt-3 mt-2 border-t border-white/[0.08] space-y-2.5">
                  <span className="text-[10px] uppercase tracking-[0.06em] font-semibold text-sky-300 block">
                    {profile.short} Chat
                  </span>
                  {qaMessages.map((msg, idx) => (
                    <div
                      key={idx}
                      className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                    >
                      {msg.role === "user" ? (
                        <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-white text-slate-950 px-3.5 py-2 text-xs font-medium leading-relaxed">
                          {msg.text}
                        </div>
                      ) : (
                        <div className="max-w-[94%] rounded-2xl rounded-tl-sm bg-sky-500/[0.1] border border-sky-300/25 px-3.5 py-2.5 space-y-1.5">
                          <span className="text-[9.5px] uppercase tracking-[0.06em] font-semibold text-sky-200/90 block">
                            {msg.source === "ai" ? "Live AI" : "Telemetry"}
                          </span>
                          {msg.text
                            .split(/\n{2,}/)
                            .map((p) => p.trim())
                            .filter(Boolean)
                            .map((p, pIdx) => (
                              <p key={pIdx} className="text-xs leading-relaxed text-slate-100">
                                {p}
                              </p>
                            ))}
                        </div>
                      )}
                    </div>
                  ))}
                  {qaLoading && (
                    <div className="flex justify-start">
                      <div className="rounded-2xl rounded-tl-sm bg-white/[0.05] border border-white/[0.1] px-3.5 py-2 text-xs text-slate-300 flex items-center gap-2">
                        <span className="w-3 h-3 border-2 border-sky-300 border-t-transparent rounded-full animate-spin" />
                        <span>Answering...</span>
                      </div>
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>
              )}
            </div>

            {/* Quick Questions */}
            <div className="space-y-2 pt-2 border-t border-white/[0.08]">
              <span className="text-[10px] uppercase tracking-[0.06em] font-semibold text-slate-300 block">
                Quick {profile.short} Questions
              </span>
              <div className="flex flex-wrap gap-1.5">
                {profile.prompts.map((pr) => (
                  <button
                    key={pr}
                    type="button"
                    onClick={() => void handleAsk(pr)}
                    className="text-[11px] px-2.5 py-1.5 rounded-lg bg-white/[0.045] hover:bg-white/[0.11] border border-white/[0.1] text-slate-200 transition-colors cursor-pointer"
                  >
                    {pr}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Bottom-Anchored Q&A Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleAsk();
            }}
            className="flex gap-2 pt-3 border-t border-white/[0.1]"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={`Ask ${profile.short} question for ${weatherData.city}...`}
              className="flex-1 bg-white/[0.05] border border-white/[0.14] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-sky-300/60"
            />
            <button
              type="submit"
              disabled={qaLoading || !question.trim()}
              className="px-4 bg-white hover:bg-sky-100 disabled:opacity-40 text-slate-950 rounded-xl transition-colors cursor-pointer flex items-center justify-center"
              aria-label="Ask role advisory"
            >
              {qaLoading ? (
                <span className="w-3.5 h-3.5 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
