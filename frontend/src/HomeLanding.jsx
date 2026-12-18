import React, { useEffect, useState } from "react";
import {
  Search,
  Sparkles,
  Radio,
  ShieldAlert,
  Leaf,
  ArrowUpRight,
} from "lucide-react";
import homeGlobe from "./assets/home-globe.jpg";
import { WeatherIcon } from "./WeatherIcon";

const FEATURED_CITIES = [
  { name: "London", code: "GB", lat: 51.5072, lon: -0.1276 },
  { name: "New York", code: "US", lat: 40.7128, lon: -74.006 },
  { name: "Tokyo", code: "JP", lat: 35.6762, lon: 139.6503 },
  { name: "Bengaluru", code: "IN", lat: 12.9716, lon: 77.5946 },
  { name: "Dubai", code: "AE", lat: 25.2048, lon: 55.2708 },
  { name: "Sydney", code: "AU", lat: -33.8688, lon: 151.2093 },
];

const CACHE_KEY = "weathergpt_home_pills_v1";
const CACHE_TTL_MS = 5 * 60 * 1000;

function wmoToCondition(code) {
  if (code === 0) return "Clear Sky";
  if (code === 1) return "Mainly Clear";
  if (code === 2) return "Partly Cloudy";
  if (code === 3) return "Overcast";
  if (code === 45 || code === 48) return "Fog";
  if ([51, 53, 55, 56, 57].includes(code)) return "Light Drizzle";
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "Rain Showers";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "Snow";
  if ([95, 96, 99].includes(code)) return "Thunderstorm";
  return "Partly Cloudy";
}

function getCopy(language) {
  if (language === "ಕನ್ನಡ") {
    return {
      eyebrow: "ಜಾಗತಿಕ ಹವಾಮಾನ ಬುದ್ಧಿವಂತಿಕೆ",
      title: "ಹವಾಮಾನ, ಸ್ಪಷ್ಟವಾಗಿ.",
      subtitle:
        "ಯಾವುದೇ ನಗರಕ್ಕೆ ನೈಜ-ಸಮಯದ ಹವಾಮಾನ, ಮಳೆ ರೇಡಾರ್ ಮತ್ತು ಗಾಳಿಯ ಗುಣಮಟ್ಟ.",
      poweredBy: "WeatherGPT AI ನಿಂದ ಚಾಲಿತ.",
      placeholder: "ಯಾವುದೇ ನಗರ, ಪ್ರದೇಶ ಅಥವಾ ವಿಮಾನ ನಿಲ್ದಾಣವನ್ನು ಹುಡುಕಿ...",
      search: "ಹುಡುಕಿ",
      cards: [
        {
          id: "Maps",
          title: "ಲೈವ್ ರೇಡಾರ್",
          desc: "ನೈಜ-ಸಮಯದ ಮಳೆ ಮತ್ತು ಚಂಡಮಾರುತ ಟ್ರ್ಯಾಕಿಂಗ್",
        },
        {
          id: "Insights",
          title: "AI ವಿಶ್ಲೇಷಣೆ",
          desc: "ಸ್ಥಳೀಯ ಹವಾಮಾನ ಸಾರಾಂಶ ಮತ್ತು ಮುನ್ಸೂಚನೆಗಳು",
        },
        {
          id: "Advisories",
          title: "ಪಾತ್ರ ಸಲಹೆಗಳು",
          desc: "ಕೃಷಿ, ಕರಾವಳಿ, ವಾಯುಯಾನ ಮತ್ತು ನಗರ ಮೋಡ್‌ಗಳು",
        },
        {
          id: "Weather",
          title: "ಗಾಳಿ ಗುಣಮಟ್ಟ & UV",
          desc: "ಜಾಗತಿಕ AQI ಮತ್ತು UV ಸೂಚ್ಯಂಕ ಮಾಹಿತಿ",
        },
      ],
    };
  }
  if (language === "हिंदी") {
    return {
      eyebrow: "वैश्विक मौसम इंटेलिजेंस",
      title: "मौसम, बिल्कुल स्पष्ट।",
      subtitle:
        "किसी भी शहर के लिए रीयल-टाइम मौसम, वर्षा रडार और वायु गुणवत्ता।",
      poweredBy: "WeatherGPT AI द्वारा संचालित।",
      placeholder: "किसी भी शहर, क्षेत्र या हवाई अड्डे को खोजें...",
      search: "खोजें",
      cards: [
        {
          id: "Maps",
          title: "लाइव रडार",
          desc: "रीयल-टाइम वर्षा और तूफ़ान ट्रैकिंग",
        },
        {
          id: "Insights",
          title: "AI इनसाइट्स",
          desc: "हाइपरलोकल मौसम विश्लेषण और ब्रीफ़िंग",
        },
        {
          id: "Advisories",
          title: "एडवाइज़री मोड",
          desc: "कृषि, तटीय, विमानन और स्मार्ट सिटी सलाह",
        },
        {
          id: "Weather",
          title: "वायु गुणवत्ता & UV",
          desc: "वैश्विक AQI और UV इंडेक्स निगरानी",
        },
      ],
    };
  }
  return {
    eyebrow: "Global Weather Intelligence",
    title: "Weather, stripped back.",
    subtitle:
      "Hyperlocal conditions, live precipitation radar, and air quality for any city.",
    poweredBy: "Driven by WeatherGPT AI.",
    placeholder: "Search any city, region, or airport...",
    search: "Search",
    cards: [
      {
        id: "Maps",
        title: "Live Radar",
        desc: "Real-time precipitation & storm tracking",
      },
      {
        id: "Insights",
        title: "AI Insights",
        desc: "Multilingual briefings & forecast intelligence",
      },
      {
        id: "Advisories",
        title: "Role Advisories",
        desc: "General, Agri, Marine, Aviation & Smart City",
      },
      {
        id: "Weather",
        title: "Air Quality & UV",
        desc: "Global EPA AQI and UV index monitoring",
      },
    ],
  };
}

export default function HomeLanding({
  searchInput,
  setSearchInput,
  onSearchCity,
  onOpenAssistant,
  language = "English",
  unit = "C",
}) {
  const [cityWeather, setCityWeather] = useState(() => {
    try {
      const raw = sessionStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.ts && Date.now() - parsed.ts < CACHE_TTL_MS && parsed.data) {
          return parsed.data;
        }
      }
    } catch {
      // Ignore storage errors
    }
    return {};
  });

  useEffect(() => {
    if (Object.keys(cityWeather).length >= FEATURED_CITIES.length) return;
    let cancelled = false;

    const loadBatch = async () => {
      try {
        const lats = FEATURED_CITIES.map((c) => c.lat).join(",");
        const lons = FEATURED_CITIES.map((c) => c.lon).join(",");
        const res = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&current=temperature_2m,weather_code,is_day&timezone=auto`,
          { signal: AbortSignal.timeout(6500) }
        );
        if (!res.ok) return;
        const json = await res.json();
        const arr = Array.isArray(json) ? json : [json];
        const map = {};
        FEATURED_CITIES.forEach((city, idx) => {
          const item = arr[idx]?.current;
          if (!item) return;
          map[city.name] = {
            tempC: Math.round(item.temperature_2m),
            condition: wmoToCondition(item.weather_code),
            isDay: item.is_day ?? 1,
          };
        });
        if (!cancelled && Object.keys(map).length > 0) {
          setCityWeather(map);
          try {
            sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data: map }));
          } catch {
            // Ignore quota errors
          }
        }
      } catch {
        // Pills remain clickable without live temps if offline
      }
    };

    void loadBatch();
    return () => {
      cancelled = true;
    };
  }, [cityWeather]);

  const copy = getCopy(language);

  const fmtTemp = (tempC) => {
    if (tempC === undefined || tempC === null) return null;
    const val = unit === "F" ? Math.round((tempC * 9) / 5 + 32) : tempC;
    return `${val}°${unit}`;
  };

  return (
    <div className="relative min-h-[calc(100vh-130px)] w-full flex flex-col justify-between">
      {/* FULL-BLEED COSMIC EARTH BACKDROP */}
      <div className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden bg-[#050608]">
        <img
          src={homeGlobe}
          alt=""
          className="w-full h-full object-cover object-center opacity-95 scale-[1.01]"
        />
        {/* Subtle dark edge vignette + calm center veil so typography stays crisp */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 68% 52% at 50% 42%, rgba(5,6,10,0.48) 0%, rgba(5,6,10,0.22) 55%, rgba(5,6,10,0.78) 100%)",
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(to bottom, rgba(5,6,10,0.68) 0%, rgba(5,6,10,0.08) 28%, rgba(5,6,10,0.18) 65%, rgba(5,6,10,0.88) 100%)",
          }}
        />

        {/* Delicate Hairline Orbital Rings */}
        <svg
          className="absolute inset-0 w-full h-full opacity-45"
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="orbitGold" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="rgba(251,191,36,0)" />
              <stop offset="45%" stopColor="rgba(251,191,36,0.45)" />
              <stop offset="75%" stopColor="rgba(186,230,253,0.25)" />
              <stop offset="100%" stopColor="rgba(251,191,36,0)" />
            </linearGradient>
          </defs>
          <ellipse
            cx="720"
            cy="640"
            rx="710"
            ry="275"
            fill="none"
            stroke="url(#orbitGold)"
            strokeWidth="1"
            transform="rotate(-7 720 640)"
          />
          <ellipse
            cx="720"
            cy="650"
            rx="620"
            ry="230"
            fill="none"
            stroke="rgba(255,255,255,0.09)"
            strokeWidth="0.9"
            strokeDasharray="6 10"
            transform="rotate(9 720 650)"
          />
        </svg>
      </div>

      {/* CENTER HERO STACK */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center max-w-3xl mx-auto w-full pt-4 pb-8 px-2">
        {/* Eyebrow Pill */}
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-black/55 border border-amber-300/25 backdrop-blur-md shadow-[0_0_24px_-6px_rgba(251,191,36,0.35)] mb-5">
          <Sparkles className="w-3 h-3 text-amber-300" strokeWidth={2} />
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-amber-100/95">
            {copy.eyebrow}
          </span>
        </div>

        {/* Display Headline */}
        <h1 className="text-4xl sm:text-5xl md:text-[62px] font-semibold tracking-[-0.035em] leading-[1.05] text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.72)]">
          {copy.title}
        </h1>

        <p className="mt-4 text-sm sm:text-[15.5px] text-slate-200/90 max-w-xl leading-relaxed drop-shadow-[0_2px_12px_rgba(0,0,0,0.7)]">
          {copy.subtitle}
          <span className="block text-slate-300/85 mt-0.5">{copy.poweredBy}</span>
        </p>

        {/* Luminous Frosted Search Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (searchInput.trim()) onSearchCity(searchInput.trim());
          }}
          className="relative w-full max-w-[600px] mt-8 group"
        >
          {/* Specular Golden Top Rim Glow */}
          <span className="pointer-events-none absolute -top-[1px] left-12 right-12 h-[1px] bg-gradient-to-r from-transparent via-amber-200/65 to-transparent" />
          <div className="flex items-center h-[58px] rounded-2xl bg-[#0b0d14]/75 backdrop-blur-xl border border-white/[0.18] shadow-[0_14px_48px_rgba(0,0,0,0.58)] transition-all focus-within:border-amber-200/55 focus-within:ring-2 focus-within:ring-amber-300/20 hover:border-white/[0.28]">
            <Search
              className="w-[18px] h-[18px] ml-5 text-slate-300 group-focus-within:text-amber-200 transition-colors shrink-0"
              strokeWidth={1.9}
            />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={copy.placeholder}
              className="flex-1 min-w-0 bg-transparent px-3.5 text-[14.5px] text-white placeholder-slate-300/70 focus:outline-none"
              autoFocus
            />
            {!searchInput && (
              <kbd className="hidden sm:inline-flex items-center justify-center text-[11px] font-medium text-slate-300 border border-white/[0.16] bg-white/[0.06] px-2 py-0.5 rounded-md mr-2 leading-none">
                /
              </kbd>
            )}
            <button
              type="submit"
              className="mr-2 px-5 h-[42px] rounded-xl bg-gradient-to-b from-amber-200/90 to-amber-400/85 hover:from-amber-100 hover:to-amber-300 text-slate-950 text-[13.5px] font-semibold transition-all cursor-pointer shrink-0 shadow-[0_2px_12px_rgba(251,191,36,0.28)]"
            >
              {copy.search}
            </button>
          </div>
        </form>

        {/* Live Featured City Pills */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5 max-w-[560px]">
          {FEATURED_CITIES.map((city) => {
            const live = cityWeather[city.name];
            const tempLabel = fmtTemp(live?.tempC);
            return (
              <button
                key={city.name}
                type="button"
                onClick={() => onSearchCity(city.name)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#0a0c12]/72 hover:bg-white/[0.14] border border-white/[0.16] hover:border-amber-200/45 backdrop-blur-md text-xs text-slate-100 transition-all cursor-pointer shadow-[0_4px_18px_rgba(0,0,0,0.4)] hover:-translate-y-0.5"
              >
                <span className="text-[10px] font-semibold tracking-[0.04em] text-slate-300 bg-white/[0.08] px-1.5 py-0.5 rounded leading-none">
                  {city.code}
                </span>
                <span className="font-medium text-white">{city.name}</span>
                {tempLabel && (
                  <span className="text-slate-200/90 tabular-nums font-semibold">
                    · {tempLabel}
                  </span>
                )}
                {live && (
                  <WeatherIcon
                    condition={live.condition}
                    isDay={live.isDay}
                    className="w-3.5 h-3.5 shrink-0"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* BOTTOM 4 FEATURE GLASS CARDS */}
      <div className="relative z-10 w-full max-w-[1280px] mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 pb-1">
        {copy.cards.map((card, idx) => {
          const isRadar = idx === 0;
          const isAI = idx === 1;
          const isAdv = idx === 2;
          return (
            <button
              key={card.title}
              type="button"
              onClick={() => {
                if (isAI) {
                  onOpenAssistant();
                } else {
                  const last = (() => {
                    try {
                      return localStorage.getItem("weathergpt_last_city") || "Bengaluru";
                    } catch {
                      return "Bengaluru";
                    }
                  })();
                  onSearchCity(last, card.id);
                }
              }}
              className="group text-left rounded-2xl bg-[#0a0c12]/68 hover:bg-[#111520]/82 border border-white/[0.13] hover:border-white/[0.28] backdrop-blur-xl px-4 py-3.5 transition-all cursor-pointer shadow-[0_10px_34px_rgba(0,0,0,0.48)] flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  {isRadar ? (
                    <Radio className="w-4 h-4 text-sky-300 shrink-0" strokeWidth={1.9} />
                  ) : isAI ? (
                    <Sparkles className="w-4 h-4 text-indigo-300 shrink-0" strokeWidth={1.9} />
                  ) : isAdv ? (
                    <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0" strokeWidth={1.9} />
                  ) : (
                    <Leaf className="w-4 h-4 text-emerald-300 shrink-0" strokeWidth={1.9} />
                  )}
                  <span className="text-[13.5px] font-semibold text-white truncate">
                    {card.title}
                  </span>
                </div>
                <p className="text-[11px] text-slate-300/85 mt-1 leading-snug truncate">
                  {card.desc}
                </p>
              </div>

              {/* Minimal Right Micro-Visual */}
              <div className="shrink-0 flex items-center">
                {isRadar ? (
                  <svg viewBox="0 0 54 22" className="w-12 h-5 opacity-85" aria-hidden="true">
                    <path
                      d="M1 16 C10 14, 14 7, 22 10 C30 13, 35 4, 44 8 C48 10, 51 9, 53 7"
                      fill="none"
                      stroke="#fbbf24"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                    />
                    <path
                      d="M1 18 C12 17, 18 13, 27 14 C35 15, 42 10, 53 12"
                      fill="none"
                      stroke="#38bdf8"
                      strokeWidth="1.3"
                      strokeLinecap="round"
                      opacity="0.7"
                    />
                  </svg>
                ) : isAI ? (
                  <div className="w-7 h-7 rounded-lg bg-indigo-400/15 border border-indigo-300/25 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <ArrowUpRight className="w-3.5 h-3.5 text-indigo-200" />
                  </div>
                ) : isAdv ? (
                  <svg viewBox="0 0 36 20" className="w-9 h-5 opacity-90" aria-hidden="true">
                    <path
                      d="M1 10 L9 10 L13 3 L18 17 L22 7 L26 10 L35 10"
                      fill="none"
                      stroke="#fbbf24"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                ) : (
                  <div className="w-11 h-1.5 rounded-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 shadow-[0_0_8px_rgba(52,211,153,0.35)]" />
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
