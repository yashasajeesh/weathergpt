// frontend/src/sunMoonUtils.js

function parseClockMinutes(str) {
  if (!str || typeof str !== "string") return null;
  const clean = str.trim();
  const match12 = clean.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (match12) {
    let h = parseInt(match12[1], 10);
    const m = parseInt(match12[2], 10);
    const mod = match12[3].toUpperCase();
    if (mod === "PM" && h < 12) h += 12;
    if (mod === "AM" && h === 12) h = 0;
    return h * 60 + m;
  }
  const match24 = clean.match(/(\d{1,2}):(\d{2})/);
  if (match24) {
    const h = parseInt(match24[1], 10);
    const m = parseInt(match24[2], 10);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) return h * 60 + m;
  }
  return null;
}

// 1. Calculate daylight duration and live sun progress along the trajectory (using city local time)
export function getSunPosition(sunriseStr, sunsetStr, localTimeStr = null) {
  const riseMins = parseClockMinutes(sunriseStr);
  const setMins = parseClockMinutes(sunsetStr);

  if (riseMins === null || setMins === null || setMins <= riseMins) {
    return { daylight: "--", progress: 0.5, isDay: true };
  }

  const totalDaylightMins = setMins - riseMins;
  const daylightHours = Math.floor(totalDaylightMins / 60);
  const daylightMins = totalDaylightMins % 60;

  let nowMins = parseClockMinutes(localTimeStr);
  if (nowMins === null) {
    const now = new Date();
    nowMins = now.getHours() * 60 + now.getMinutes();
  }

  let progress = 0;
  let isDay = true;
  if (nowMins < riseMins) {
    progress = 0;
    isDay = false;
  } else if (nowMins > setMins) {
    progress = 1;
    isDay = false;
  } else {
    progress = Math.min(1, Math.max(0, (nowMins - riseMins) / totalDaylightMins));
  }

  return {
    daylight: `${daylightHours}h ${daylightMins}m`,
    progress, // 0.0 to 1.0
    isDay,
  };
}

// 2. Approximate lunar cycle and phase description
export function getMoonPhase() {
  const date = new Date();
  const knownNewMoon = new Date(Date.UTC(2023, 0, 21, 20, 53));
  const synodicMonth = 29.53058867;
  const daysSince = (date - knownNewMoon) / (1000 * 60 * 60 * 24);
  const cyclePos = ((daysSince % synodicMonth) + synodicMonth) % synodicMonth;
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

// 3. Dynamic Health Advice for AQI
export function getAqiAdvisory(aqi) {
  if (aqi === null || aqi === undefined) return "Air quality telemetry is currently unavailable.";
  const val = Number(aqi);
  if (Number.isNaN(val)) return "Air quality telemetry is currently unavailable.";
  if (val <= 50) return "Safe and healthy to be outdoors.";
  if (val <= 100) return "Acceptable air quality. Unusually sensitive people should limit prolonged exertion.";
  if (val <= 150) return "Unhealthy for sensitive groups. Reduce strenuous outdoor exercise.";
  if (val <= 200) return "Unhealthy air quality. Wear an N95 mask and close windows.";
  if (val <= 300) return "Very unhealthy air quality. Avoid outdoor exertion.";
  return "Hazardous air quality. Stay indoors and keep windows closed.";
}

// 4. Dynamic Protection Advice for UV
export function getUvAdvisory(uv) {
  const val = Number(uv) || 0;
  if (val <= 2) return "Low UV. You can safely stay outdoors without sunscreen.";
  if (val <= 5) return "Moderate UV. Use sun protection (SPF 30+) and wear sunglasses.";
  if (val <= 7) return "High UV. Wear hats, sunglasses, and reapply sunscreen regularly.";
  if (val <= 10) return "Very High UV. Extra protection needed. Avoid midday sun.";
  return "Extreme UV. Unprotected skin burns in minutes. Seek shade.";
}

// 5. Determines phase of day based on city's local hour or time string
export function getTimeOfDayTheme(sunriseStr, sunsetStr, timeStr, localHour = null) {
  let currentHour = new Date().getHours();

  if (typeof localHour === "number" && localHour >= 0 && localHour <= 23) {
    currentHour = localHour;
  } else if (timeStr) {
    const mins = parseClockMinutes(timeStr);
    if (mins !== null) currentHour = Math.floor(mins / 60);
  }

  // Morning / Dawn (5 AM - 10 AM)
  if (currentHour >= 5 && currentHour < 10) {
    return {
      period: "morning",
      label: "Morning Dawn",
      bgImage: "https://images.unsplash.com/photo-1470240731273-7821a6eeb6bd?auto=format&fit=crop&w=1200&q=80",
      glow: "from-amber-500/20 via-orange-500/10 to-transparent",
    };
  }

  // Afternoon / Midday (10 AM - 4 PM)
  if (currentHour >= 10 && currentHour < 16) {
    return {
      period: "afternoon",
      label: "Daylight Peak",
      bgImage: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1200&q=80",
      glow: "from-sky-500/20 via-blue-500/10 to-transparent",
    };
  }

  // Sunset / Golden Hour (4 PM - 7 PM)
  if (currentHour >= 16 && currentHour < 19) {
    return {
      period: "sunset",
      label: "Golden Hour",
      bgImage: "https://images.unsplash.com/photo-1495616811223-4d98c6e9c869?auto=format&fit=crop&w=1200&q=80",
      glow: "from-orange-600/30 via-rose-500/15 to-transparent",
    };
  }

  // Evening / Dusk (7 PM - 9 PM)
  if (currentHour >= 19 && currentHour < 21) {
    return {
      period: "evening",
      label: "Twilight Dusk",
      bgImage: "https://images.unsplash.com/photo-1518495973542-4542c06a5843?auto=format&fit=crop&w=1200&q=80",
      glow: "from-indigo-600/25 via-purple-900/15 to-transparent",
    };
  }

  // Night (9 PM - 5 AM) - Clear dark mountain starry sky
  return {
    period: "night",
    label: "Midnight Calm",
    bgImage: "https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1200&q=80",
    glow: "from-blue-900/30 via-indigo-950/20 to-transparent",
  };
}
