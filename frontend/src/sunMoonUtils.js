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

// 1. Calculate daylight duration and live sun progress along the trajectory (city local time)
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
    progress,
    isDay,
  };
}

// 2. Approximate lunar cycle, illumination, and phase fraction (0..1)
export function getMoonPhase() {
  const date = new Date();
  const knownNewMoon = new Date(Date.UTC(2023, 0, 21, 20, 53));
  const synodicMonth = 29.53058867;
  const daysSince = (date - knownNewMoon) / (1000 * 60 * 60 * 24);
  const cyclePos = ((daysSince % synodicMonth) + synodicMonth) % synodicMonth;
  const phaseFrac = cyclePos / synodicMonth;
  const illuminated = Math.round(((1 - Math.cos(phaseFrac * 2 * Math.PI)) / 2) * 100);

  if (phaseFrac < 0.03 || phaseFrac > 0.97) return { name: "New Moon", icon: "🌑", illum: illuminated, phase: phaseFrac };
  if (phaseFrac < 0.22) return { name: "Waxing Crescent", icon: "🌒", illum: illuminated, phase: phaseFrac };
  if (phaseFrac < 0.28) return { name: "First Quarter", icon: "🌓", illum: illuminated, phase: phaseFrac };
  if (phaseFrac < 0.47) return { name: "Waxing Gibbous", icon: "🌔", illum: illuminated, phase: phaseFrac };
  if (phaseFrac < 0.53) return { name: "Full Moon", icon: "🌕", illum: illuminated, phase: phaseFrac };
  if (phaseFrac < 0.72) return { name: "Waning Gibbous", icon: "🌖", illum: illuminated, phase: phaseFrac };
  if (phaseFrac < 0.78) return { name: "Last Quarter", icon: "🌗", illum: illuminated, phase: phaseFrac };
  return { name: "Waning Crescent", icon: "🌘", illum: illuminated, phase: phaseFrac };
}

// 3. Concise Health Advice for AQI
export function getAqiAdvisory(aqi) {
  if (aqi === null || aqi === undefined) return "Air quality telemetry unavailable.";
  const val = Number(aqi);
  if (Number.isNaN(val)) return "Air quality telemetry unavailable.";
  if (val <= 50) return "Clean air. Ideal for outdoor activity.";
  if (val <= 100) return "Acceptable air quality for most people.";
  if (val <= 150) return "Sensitive groups should reduce prolonged exertion.";
  if (val <= 200) return "Limit outdoor activity. Consider a mask outside.";
  if (val <= 300) return "Avoid prolonged outdoor exertion.";
  return "Hazardous conditions. Remain indoors.";
}

// 4. Concise Protection Advice for UV
export function getUvAdvisory(uv) {
  const val = Number(uv) || 0;
  if (val <= 2) return "Minimal protection needed.";
  if (val <= 5) return "SPF 30+ and sunglasses recommended midday.";
  if (val <= 7) return "Seek shade between 11 AM and 3 PM. Reapply SPF.";
  if (val <= 10) return "Extra protection required. Minimize direct sun.";
  return "Extreme exposure risk. Avoid midday sun.";
}

// 5. Restrained obsidian atmospheric tint derived from time of day & condition (no stock photo cutouts)
export function getTimeOfDayTheme(sunriseStr, sunsetStr, timeStr, localHour = null, condition = "") {
  let currentHour = new Date().getHours();

  if (typeof localHour === "number" && localHour >= 0 && localHour <= 23) {
    currentHour = localHour;
  } else if (timeStr) {
    const mins = parseClockMinutes(timeStr);
    if (mins !== null) currentHour = Math.floor(mins / 60);
  }

  const cond = String(condition).toLowerCase();
  if (/thunder|storm/.test(cond)) {
    return {
      period: "storm",
      label: "Storm",
      atmosphere:
        "radial-gradient(ellipse 80% 70% at 88% 8%, rgba(113, 113, 122, 0.22), rgba(56, 72, 102, 0.14) 45%, transparent 78%)",
    };
  }
  if (/rain|drizzle|shower/.test(cond)) {
    return {
      period: "rain",
      label: "Precipitation",
      atmosphere:
        "radial-gradient(ellipse 80% 70% at 88% 6%, rgba(56, 130, 186, 0.16), rgba(30, 58, 92, 0.1) 45%, transparent 78%)",
    };
  }
  if (currentHour >= 5 && currentHour < 10) {
    return {
      period: "morning",
      label: "Morning",
      atmosphere:
        "radial-gradient(ellipse 80% 70% at 88% 6%, rgba(217, 155, 92, 0.16), rgba(146, 98, 60, 0.08) 45%, transparent 78%)",
    };
  }
  if (currentHour >= 10 && currentHour < 16) {
    return {
      period: "afternoon",
      label: "Daylight",
      atmosphere:
        "radial-gradient(ellipse 80% 70% at 88% 6%, rgba(125, 165, 204, 0.15), rgba(64, 92, 128, 0.07) 45%, transparent 78%)",
    };
  }
  if (currentHour >= 16 && currentHour < 19) {
    return {
      period: "sunset",
      label: "Golden Hour",
      atmosphere:
        "radial-gradient(ellipse 80% 70% at 88% 8%, rgba(204, 118, 72, 0.18), rgba(120, 62, 74, 0.09) 45%, transparent 78%)",
    };
  }
  if (currentHour >= 19 && currentHour < 21) {
    return {
      period: "evening",
      label: "Dusk",
      atmosphere:
        "radial-gradient(ellipse 80% 70% at 88% 8%, rgba(99, 102, 148, 0.16), rgba(55, 52, 82, 0.08) 45%, transparent 78%)",
    };
  }
  return {
    period: "night",
    label: "Night",
    atmosphere:
      "radial-gradient(ellipse 80% 70% at 88% 6%, rgba(82, 92, 120, 0.16), rgba(39, 39, 48, 0.08) 48%, transparent 78%)",
  };
}
