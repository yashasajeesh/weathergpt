import React, { useEffect, useMemo, useState } from "react";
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
} from "lucide-react";
import { API_BASE_URL } from "./config";

const PROFILES = [
  {
    id: "General",
    label: "General User",
    short: "General",
    icon: User,
    accent: "text-sky-300",
    activeBg: "bg-sky-400/[0.14] border-sky-300/40",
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
    accent: "text-emerald-400",
    activeBg: "bg-emerald-400/[0.14] border-emerald-300/40",
    description: "Rainfall, humidity, wind, soil conditions, field suitability, and irrigation considerations.",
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
    activeBg: "bg-cyan-400/[0.14] border-cyan-300/40",
    description: "Coastal wind, storm risk, wave height/period where available, visibility, and severe weather.",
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
    activeBg: "bg-indigo-400/[0.14] border-indigo-300/40",
    description: "Surface and upper-level wind, visibility, precipitation, thunderstorms, and cloud cover.",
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
    activeBg: "bg-amber-400/[0.14] border-amber-300/40",
    description: "Rainfall intensity, urban disruption risk, potential waterlogging, alerts, and infrastructure monitoring.",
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

function buildRoleLocalAdvisory(profileId, weatherData, extra, language, unit) {
  if (!weatherData) return "";
  const city = weatherData.city || "your location";
  const cond = (weatherData.condition || "mixed conditions").toLowerCase();
  const temp = weatherData.temperature;
  const tempStr = formatTemp(temp, unit);
  const hum = weatherData.humidity || "--";
  const wind = weatherData.wind || "--";
  const vis = weatherData.visibility || "--";
  const hourly = (weatherData.hourly || []).slice(0, 12);
  const maxRain = Math.max(0, ...hourly.map((h) => h.rain_prob || 0));
  const tmrw = (weatherData.forecast || [])[1];
  const isStorm = /thunder|storm|hail/.test(cond);

  if (language === "ಕನ್ನಡ") {
    return `${city} (${profileId}): ಸದ್ಯ ${tempStr}, ${cond}, ತೇವಾಂಶ ${hum}, ಗಾಳಿ ${wind}. ಮುಂದಿನ 12 ಗಂಟೆಗಳಲ್ಲಿ ಮಳೆ ಸಾಧ್ಯತೆ ${maxRain}%. ${
      maxRain >= 50 ? "ಹೊರಗಿನ ಯೋಜನೆಗಳನ್ನು ಮಳೆಗೆ ಅನುಗುಣವಾಗಿ ಹೊಂದಿಸಿಕೊಳ್ಳಿ." : "ಸದ್ಯಕ್ಕೆ ಪರಿಸ್ಥಿತಿ ಸಾಮಾನ್ಯವಾಗಿದೆ."
    }`;
  }
  if (language === "हिंदी") {
    return `${city} (${profileId}): अभी तापमान ${tempStr}, मौसम ${cond}, नमी ${hum}, हवा ${wind}। अगले 12 घंटों में बारिश की संभावना ${maxRain}% है। ${
      maxRain >= 50 ? "बाहरी गतिविधियों की योजना बारिश के अनुसार बनाएं।" : "फ़िलहाल मौसम सामान्य बना हुआ है।"
    }`;
  }

  if (profileId === "Agriculture") {
    const soilM = extra?.current?.soil_moisture_0_to_1cm;
    const soilT = extra?.current?.soil_temperature_0cm;
    const soilNote =
      soilM != null
        ? ` Surface soil moisture is ${soilM.toFixed(2)} m³/m³${soilT != null ? ` at ${formatTemp(soilT, unit)}` : ""}.`
        : "";
    if (maxRain >= 50) {
      return `Rain is expected in ${city} over the next 12 hours (peak ${maxRain}%), with ${tempStr}, ${hum} humidity, and ${wind} winds.${soilNote} Depending on crop and soil conditions, outdoor field operations and irrigation may need to be planned around the rainfall.`;
    }
    return `Field weather in ${city} is generally steady (${tempStr}, ${hum} humidity, ${wind} winds, rain chance up to ${maxRain}%).${soilNote} Review local soil conditions before adjusting irrigation or outdoor operations.`;
  }

  if (profileId === "Marine & Coastal") {
    const waveH = extra?.current?.wave_height;
    const waveP = extra?.current?.wave_period;
    const waveNote =
      waveH != null
        ? ` Coastal wave height is near ${waveH} m${waveP != null ? ` (${waveP}s period)` : ""}.`
        : " Wave height data is not available for this inland coordinate.";
    const stormNote = isStorm
      ? " Thunderstorm activity detected — avoid open water."
      : maxRain >= 60
      ? " Elevated shower risk may reduce coastal visibility."
      : " No immediate storm signature detected in current telemetry.";
    return `Marine & Coastal outlook for ${city}: wind ${wind}, visibility ${vis}, peak precipitation chance ${maxRain}%.${waveNote}${stormNote}`;
  }

  if (profileId === "Aviation") {
    const w80 = (extra?.hourly?.wind_speed_80m || []).find((v) => v != null);
    const w120 = (extra?.hourly?.wind_speed_120m || []).find((v) => v != null);
    const cloud = extra?.current?.cloud_cover;
    const altNote =
      w80 != null || w120 != null
        ? ` Upper-level model winds near 80m: ${w80 != null ? `${Math.round(w80)} km/h` : "--"}, 120m: ${w120 != null ? `${Math.round(w120)} km/h` : "--"}.`
        : "";
    const stormNote = isStorm ? " Thunderstorm risk present — convective hazard likely." : "";
    return `Aviation summary for ${city}: surface wind ${wind}, visibility ${vis}, cloud cover ${cloud != null ? `${cloud}%` : "--"}, precipitation probability up to ${maxRain}%.${altNote}${stormNote}`;
  }

  if (profileId === "Smart City") {
    const risk = isStorm || maxRain >= 75 ? "High" : maxRain >= 45 ? "Moderate" : "Low";
    return `Smart City risk level for ${city} is ${risk}: peak rain probability ${maxRain}% in the next 12 hours, temperature ${tempStr}, wind ${wind}, and visibility ${vis}. ${
      risk === "High"
        ? "Potential localized waterlogging and transit delays — monitor municipal drainage and traffic feeds closely."
        : risk === "Moderate"
        ? "Intermittent showers could slow peak-hour commutes. Keep drainage and alert monitoring active."
        : "Weather disruption risk to urban infrastructure is currently low."
    }`;
  }

  const tmrwNote = tmrw
    ? ` Tomorrow (${tmrw.day}) trends ${formatTemp(tmrw.min_c, unit)}–${formatTemp(tmrw.max_c, unit)}${tmrw.rain ? ` with a ${tmrw.rain} rain chance` : ""}.`
    : "";
  if (maxRain >= 50) {
    return `Rain is likely in ${city} over the next 12 hours (peak ${maxRain}%) at ${tempStr} with ${wind} winds. Carry an umbrella if travelling.${tmrwNote}`;
  }
  return `Conditions in ${city} are ${cond} at ${tempStr} (humidity ${hum}, wind ${wind}, visibility ${vis}). Rain chance stays around ${maxRain}% peak over the next 12 hours.${tmrwNote}`;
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

export default function AdvisoriesView({ weatherData, unit = "C", language = "English", activeAlerts = [] }) {
  const [selectedRole, setSelectedRole] = useState("General");
  const [extraData, setExtraData] = useState(null);
  const [advisoryText, setAdvisoryText] = useState("");
  const [loadedKey, setLoadedKey] = useState("");
  const [question, setQuestion] = useState("");
  const [qaReply, setQaReply] = useState("");
  const [qaLoading, setQaLoading] = useState(false);

  const profile = useMemo(
    () => PROFILES.find((p) => p.id === selectedRole) || PROFILES[0],
    [selectedRole]
  );

  const requestKey = weatherData
    ? `${selectedRole}|${weatherData.city}|${language}|${unit}`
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

      try {
        const res = await fetch(`${API_BASE_URL}/chat-role`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            city: wData.city,
            role: roleId,
            language: lang,
            message: `Give a clear, practical ${roleId} weather advisory for ${wData.city} covering upcoming conditions and precautions.`,
          }),
          signal: AbortSignal.timeout(7000),
        });
        if (res.ok) {
          const json = await res.json();
          if (!json.error) {
            roleExtra = json.extra_data || null;
            reply = json.reply || null;
          }
        }
      } catch {
        // Backend offline — fall through to direct Open-Meteo supplementary telemetry
      }

      if (!roleExtra && (roleId === "Agriculture" || roleId === "Marine & Coastal" || roleId === "Aviation")) {
        roleExtra = await fetchRoleExtraDirect(roleId, wData.lat, wData.lon);
      }

      if (cancelled) return;
      setExtraData(roleExtra);
      setAdvisoryText(reply || buildRoleLocalAdvisory(roleId, wData, roleExtra, lang, u));
      setQaReply("");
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
    setQaLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/chat-role`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          city: weatherData.city,
          role: selectedRole,
          language,
          message: q,
        }),
        signal: AbortSignal.timeout(9000),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.reply) {
          setQaReply(json.reply);
          return;
        }
      }
      throw new Error("Role Q&A fallback");
    } catch {
      setQaReply(buildRoleLocalAdvisory(selectedRole, weatherData, extraData, language, unit));
    } finally {
      setQaLoading(false);
    }
  };

  if (!weatherData) {
    return (
      <div className="panel rounded-2xl p-10 text-center w-full">
        <ShieldCheck className="w-9 h-9 text-slate-400 mx-auto mb-3" strokeWidth={1.6} />
        <p className="text-sm font-medium text-white">No city selected</p>
        <p className="text-xs text-slate-300 mt-1">
          Search for a city first to activate role-based weather advisories.
        </p>
      </div>
    );
  }

  const hourly = (weatherData.hourly || []).slice(0, 12);
  const maxRain12h = Math.max(0, ...hourly.map((h) => h.rain_prob || 0));
  const condLower = (weatherData.condition || "").toLowerCase();
  const isStorm = /thunder|storm|hail/.test(condLower);

  const metricCards = (() => {
    if (selectedRole === "Agriculture") {
      const soilM = extraData?.current?.soil_moisture_0_to_1cm;
      const soilT = extraData?.current?.soil_temperature_0cm;
      const et0 = (extraData?.hourly?.evapotranspiration || []).find((v) => v != null);
      const suitability = maxRain12h >= 60 ? "Delay field work" : maxRain12h >= 35 ? "Plan around rain" : "Favorable";
      return [
        { label: "Temperature", value: formatTemp(weatherData.temperature, unit), icon: Thermometer, tint: "text-amber-300" },
        { label: "12h Rain Chance", value: `${maxRain12h}%`, icon: CloudRain, tint: "text-sky-400" },
        { label: "Humidity", value: weatherData.humidity, icon: Droplets, tint: "text-sky-300" },
        { label: "Wind", value: weatherData.wind, icon: Wind, tint: "text-teal-300" },
        { label: "Soil Moisture", value: soilM != null ? `${soilM.toFixed(2)} m³/m³` : "N/A", icon: Sprout, tint: "text-emerald-400" },
        { label: "Soil Temp (0cm)", value: soilT != null ? formatTemp(soilT, unit) : "N/A", icon: Thermometer, tint: "text-orange-300" },
        { label: "Evapotranspiration", value: et0 != null ? `${et0.toFixed(2)} mm` : "N/A", icon: Droplets, tint: "text-cyan-300" },
        { label: "Field Suitability", value: suitability, icon: ShieldCheck, tint: maxRain12h >= 60 ? "text-amber-300" : "text-emerald-400" },
      ];
    }

    if (selectedRole === "Marine & Coastal") {
      const mCurr = extraData?.current || {};
      const waveH = mCurr.wave_height;
      const waveP = mCurr.wave_period;
      const waveDir = mCurr.wave_direction;
      return [
        { label: "Wind", value: weatherData.wind, icon: Wind, tint: "text-cyan-300" },
        { label: "Wave Height", value: waveH != null ? `${waveH} m` : "Inland / N/A", icon: Waves, tint: "text-sky-400" },
        { label: "Wave Period", value: waveP != null ? `${waveP} s` : "N/A", icon: Gauge, tint: "text-indigo-300" },
        { label: "Wave Direction", value: waveDir != null ? `${Math.round(waveDir)}°` : "N/A", icon: Compass, tint: "text-teal-300" },
        { label: "Visibility", value: weatherData.visibility, icon: Eye, tint: "text-slate-200" },
        { label: "Storm Risk", value: isStorm ? "Elevated" : maxRain12h >= 60 ? "Showers" : "Low", icon: AlertTriangle, tint: isStorm ? "text-rose-400" : "text-emerald-400" },
        { label: "Rain Chance (12h)", value: `${maxRain12h}%`, icon: CloudRain, tint: "text-sky-300" },
        { label: "Pressure", value: weatherData.pressure, icon: Gauge, tint: "text-slate-200" },
      ];
    }

    if (selectedRole === "Aviation") {
      const w80 = (extraData?.hourly?.wind_speed_80m || []).find((v) => v != null);
      const w120 = (extraData?.hourly?.wind_speed_120m || []).find((v) => v != null);
      const cloud = extraData?.current?.cloud_cover;
      return [
        { label: "Surface Wind", value: weatherData.wind, icon: Wind, tint: "text-indigo-300" },
        { label: "Wind at 80m", value: w80 != null ? `${Math.round(w80)} km/h` : "N/A", icon: Wind, tint: "text-sky-300" },
        { label: "Wind at 120m", value: w120 != null ? `${Math.round(w120)} km/h` : "N/A", icon: Wind, tint: "text-cyan-300" },
        { label: "Visibility", value: weatherData.visibility, icon: Eye, tint: "text-slate-100" },
        { label: "Cloud Cover", value: cloud != null ? `${cloud}%` : "N/A", icon: Cloud, tint: "text-slate-300" },
        { label: "Precipitation", value: `${maxRain12h}%`, icon: CloudRain, tint: "text-sky-400" },
        { label: "Thunderstorms", value: isStorm ? "Active / Likely" : "None reported", icon: AlertTriangle, tint: isStorm ? "text-rose-400" : "text-emerald-400" },
        { label: "Pressure (QNH ref)", value: weatherData.pressure, icon: Gauge, tint: "text-amber-200" },
      ];
    }

    if (selectedRole === "Smart City") {
      const risk = isStorm || maxRain12h >= 75 ? "High" : maxRain12h >= 45 ? "Moderate" : "Low";
      const precipTotal = (extraData?.hourly?.precipitation || [])
        .slice(0, 12)
        .reduce((acc, v) => acc + (Number(v) || 0), 0);
      return [
        { label: "Rain Chance (12h)", value: `${maxRain12h}%`, icon: CloudRain, tint: "text-sky-400" },
        { label: "Waterlogging Risk", value: risk, icon: AlertTriangle, tint: risk === "High" ? "text-rose-400" : risk === "Moderate" ? "text-amber-300" : "text-emerald-400" },
        { label: "Rainfall Intensity", value: precipTotal > 0 ? `${precipTotal.toFixed(1)} mm` : "Trace / Low", icon: Droplets, tint: "text-sky-300" },
        { label: "Active Alerts", value: `${activeAlerts.length}`, icon: ShieldCheck, tint: activeAlerts.length > 0 ? "text-amber-300" : "text-emerald-400" },
        { label: "Wind Impact", value: weatherData.wind, icon: Wind, tint: "text-teal-300" },
        { label: "Visibility", value: weatherData.visibility, icon: Eye, tint: "text-slate-200" },
        { label: "Air Quality", value: weatherData.aqi != null ? `${weatherData.aqi} ${weatherData.aqi_label}` : "N/A", icon: Building2, tint: weatherData.aqi > 100 ? "text-orange-400" : "text-emerald-400" },
        { label: "Temperature", value: formatTemp(weatherData.temperature, unit), icon: Thermometer, tint: "text-amber-200" },
      ];
    }

    return [
      { label: "Temperature", value: formatTemp(weatherData.temperature, unit), icon: Thermometer, tint: "text-amber-300" },
      { label: "Feels Like", value: formatTemp(weatherData.apparent_temperature, unit), icon: Thermometer, tint: "text-orange-300" },
      { label: "Rain Chance (12h)", value: `${maxRain12h}%`, icon: CloudRain, tint: "text-sky-400" },
      { label: "Wind", value: weatherData.wind, icon: Wind, tint: "text-teal-300" },
      { label: "Humidity", value: weatherData.humidity, icon: Droplets, tint: "text-sky-300" },
      { label: "Visibility", value: weatherData.visibility, icon: Eye, tint: "text-slate-200" },
      { label: "UV Index", value: `${weatherData.uv_index} ${weatherData.uv_label}`, icon: Info, tint: "text-amber-200" },
      { label: "Air Quality", value: weatherData.aqi != null ? `${weatherData.aqi} ${weatherData.aqi_label}` : "N/A", icon: ShieldCheck, tint: weatherData.aqi > 100 ? "text-orange-400" : "text-emerald-400" },
    ];
  })();

  const ProfileIcon = profile.icon;

  return (
    <div className="space-y-5 w-full">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-2">
        <div>
          <h2 className="text-xl font-semibold tracking-[-0.02em] text-white">
            Role-Based Weather Advisories · {weatherData.city}
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            Single unified Weather Intelligence Engine tailored across 5 operational & everyday profiles
          </p>
        </div>
        <span className="text-[11px] font-medium text-slate-300 tabular-nums">
          {weatherData.time} · {language}
        </span>
      </div>

      {/* 5 Profile Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {PROFILES.map((p) => {
          const PIcon = p.icon;
          const active = selectedRole === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedRole(p.id)}
              className={`panel rounded-2xl p-3.5 text-left transition-all cursor-pointer border ${
                active ? p.activeBg : "hover:bg-white/[0.06] hover:border-white/[0.18]"
              }`}
            >
              <div className="flex items-center gap-2 mb-1.5">
                <PIcon className={`w-4 h-4 shrink-0 ${active ? p.accent : "text-slate-300"}`} strokeWidth={1.85} />
                <span className={`text-[13px] font-semibold truncate ${active ? "text-white" : "text-slate-200"}`}>
                  {p.short}
                </span>
              </div>
              <p className="text-[11px] text-slate-300/90 line-clamp-2 leading-snug">
                {p.description}
              </p>
            </button>
          );
        })}
      </div>

      {/* Profile Disclaimer (Prominent amber for Aviation, clear note for others) */}
      {profile.disclaimer && (
        <div
          className={`rounded-2xl px-4 py-3 border text-xs flex items-start gap-2.5 ${
            profile.id === "Aviation"
              ? "bg-amber-500/[0.12] border-amber-400/35 text-amber-100"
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

      {/* Main Content Split */}
      <div className="grid grid-cols-12 gap-5 items-stretch">
        {/* Left: Role-Specific Telemetry Grid */}
        <section className="col-span-12 lg:col-span-7 panel rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-white">
              <ProfileIcon className={`w-4 h-4 ${profile.accent}`} strokeWidth={1.85} />
              {profile.label} Telemetry
            </span>
            <span className="text-[11px] text-slate-300">{weatherData.condition}</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1">
            {metricCards.map((m) => {
              const MIcon = m.icon;
              return (
                <div
                  key={m.label}
                  className="rounded-xl bg-white/[0.04] border border-white/[0.1] p-3.5 flex flex-col justify-between min-h-[88px]"
                >
                  <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.06em] text-slate-300 font-semibold">
                    <MIcon className={`w-3.5 h-3.5 shrink-0 ${m.tint}`} strokeWidth={1.85} />
                    <span className="truncate">{m.label}</span>
                  </span>
                  <p className="text-[15px] font-semibold text-white tabular-nums mt-2">
                    {m.value}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: Unified Weather Intelligence Engine Advisory + Q&A */}
        <section className="col-span-12 lg:col-span-5 panel rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div>
              <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-amber-300 mb-2">
                <Sparkles className="w-3.5 h-3.5" strokeWidth={1.85} />
                Unified Intelligence Advisory
              </span>
              {advisoryLoading ? (
                <div className="flex items-center gap-2 text-xs text-slate-300 py-2">
                  <span className="w-3.5 h-3.5 border border-sky-300 border-t-transparent rounded-full animate-spin" />
                  <span>Generating {profile.label} advisory...</span>
                </div>
              ) : (
                <p className="text-[13.5px] leading-relaxed text-slate-100">
                  {advisoryText}
                </p>
              )}
            </div>

            {qaReply && (
              <div className="rounded-xl bg-white/[0.05] border border-white/[0.12] p-3.5">
                <span className="text-[10px] uppercase tracking-[0.06em] font-semibold text-sky-300 block mb-1">
                  Follow-up Answer
                </span>
                <p className="text-xs leading-relaxed text-slate-100">{qaReply}</p>
              </div>
            )}

            <div className="space-y-1.5">
              <span className="text-[10px] uppercase tracking-[0.06em] font-semibold text-slate-300 block">
                Quick {profile.short} Questions
              </span>
              <div className="flex flex-wrap gap-1.5">
                {profile.prompts.map((pr) => (
                  <button
                    key={pr}
                    type="button"
                    onClick={() => void handleAsk(pr)}
                    className="text-[11px] px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.1] text-slate-200 transition-colors cursor-pointer"
                  >
                    {pr}
                  </button>
                ))}
              </div>
            </div>
          </div>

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
              className="flex-1 bg-white/[0.05] border border-white/[0.14] rounded-xl px-3 py-2 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-sky-300/60"
            />
            <button
              type="submit"
              disabled={qaLoading || !question.trim()}
              className="px-3.5 bg-white hover:bg-sky-100 disabled:opacity-40 text-slate-950 rounded-xl transition-colors cursor-pointer flex items-center justify-center"
              aria-label="Ask role advisory"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
