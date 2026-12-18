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

// 5. Dynamic dark-theme atmosphere tokens (brighter, warmer/airier vibes during daytime while staying dark-themed)
export function getTimeOfDayTheme(sunriseStr, sunsetStr, timeStr, localHour = null, condition = "", isDayFlag = null) {
  let currentHour = new Date().getHours();

  if (typeof localHour === "number" && localHour >= 0 && localHour <= 23) {
    currentHour = localHour;
  } else if (timeStr) {
    const mins = parseClockMinutes(timeStr);
    if (mins !== null) currentHour = Math.floor(mins / 60);
  }

  const daytime =
    isDayFlag === 1 || isDayFlag === 0
      ? isDayFlag === 1
      : currentHour >= 5 && currentHour < 19;
  const cond = String(condition).toLowerCase();

  // Morning (5 AM - 10 AM) — Luminous soft white-sunlight over warm charcoal matching hero-morning.jpg
  if (currentHour >= 5 && currentHour < 10) {
    const isWet = /rain|drizzle|shower/.test(cond);
    return {
      period: "morning",
      label: isWet ? "Rainy Morning" : "Morning",
      isDaytime: true,
      shellBg: isWet
        ? "linear-gradient(150deg, #272522 0%, #1b1a1a 48%, #131315 100%)"
        : "linear-gradient(150deg, #2c2620 0%, #1e1b19 46%, #141315 100%)",
      sidebarBg: "rgba(24, 22, 20, 0.86)",
      headerBg: isWet ? "rgba(27, 25, 23, 0.74)" : "rgba(30, 26, 22, 0.72)",
      panelBg: isWet ? "rgba(29, 27, 25, 0.72)" : "rgba(32, 28, 25, 0.70)",
      panelBorder: "rgba(255, 248, 236, 0.16)",
      atmosphere: isWet
        ? "radial-gradient(ellipse 96% 86% at 88% 2%, rgba(255, 246, 228, 0.20), rgba(236, 218, 192, 0.10) 42%, rgba(255, 255, 255, 0.04) 70%, transparent 86%)"
        : "radial-gradient(ellipse 96% 86% at 88% 2%, rgba(255, 248, 225, 0.26), rgba(253, 228, 178, 0.14) 40%, rgba(255, 255, 255, 0.06) 70%, transparent 88%)",
      heroScrimRight:
        "linear-gradient(to right, rgba(24, 21, 19, 0.88) 0%, rgba(24, 21, 19, 0.54) 42%, rgba(255, 248, 232, 0.06) 100%)",
      heroScrimBottom:
        "linear-gradient(to top, rgba(26, 23, 21, 0.96) 0%, rgba(26, 23, 21, 0) 56%, rgba(255, 250, 238, 0.08) 100%)",
      badgeClass: "bg-white/14 text-amber-50 border-white/25",
    };
  }

  // Storm (outside early morning)
  if (/thunder|storm/.test(cond)) {
    return {
      period: "storm",
      label: daytime ? "Stormy Day" : "Stormy Night",
      isDaytime: daytime,
      shellBg: daytime
        ? "linear-gradient(160deg, #161824 0%, #10121b 60%, #0b0d14 100%)"
        : "linear-gradient(160deg, #0e0f17 0%, #090a10 100%)",
      sidebarBg: "rgba(13, 14, 22, 0.9)",
      headerBg: "rgba(16, 17, 26, 0.82)",
      panelBg: "rgba(22, 24, 35, 0.82)",
      panelBorder: "rgba(196, 181, 253, 0.14)",
      atmosphere:
        "radial-gradient(ellipse 85% 75% at 82% 0%, rgba(167, 139, 250, 0.20), rgba(251, 191, 36, 0.08) 45%, transparent 78%)",
      badgeClass: "bg-amber-400/15 text-amber-200 border-amber-400/30",
    };
  }

  // Rain / Drizzle (midday / evening / night)
  if (/rain|drizzle|shower/.test(cond)) {
    if (daytime) {
      return {
        period: "rain",
        label: "Rainy Day",
        isDaytime: true,
        shellBg: "linear-gradient(160deg, #191d22 0%, #11161e 55%, #0c121b 100%)",
        sidebarBg: "rgba(15, 19, 26, 0.88)",
        headerBg: "rgba(18, 22, 30, 0.78)",
        panelBg: "rgba(22, 28, 38, 0.76)",
        panelBorder: "rgba(186, 214, 245, 0.15)",
        atmosphere:
          "radial-gradient(ellipse 90% 80% at 80% 0%, rgba(251, 191, 36, 0.14), rgba(56, 189, 248, 0.14) 48%, transparent 80%)",
        badgeClass: "bg-sky-400/15 text-sky-200 border-sky-400/30",
      };
    }
    return {
      period: "rain",
      label: "Rainy Night",
      isDaytime: false,
      shellBg: "linear-gradient(160deg, #0b111a 0%, #080c12 100%)",
      sidebarBg: "rgba(9, 13, 19, 0.92)",
      headerBg: "rgba(10, 15, 22, 0.85)",
      panelBg: "rgba(14, 20, 29, 0.86)",
      panelBorder: "rgba(125, 175, 230, 0.12)",
      atmosphere:
        "radial-gradient(ellipse 85% 75% at 82% 0%, rgba(56, 130, 186, 0.20), rgba(30, 58, 92, 0.10) 48%, transparent 78%)",
      badgeClass: "bg-sky-400/12 text-sky-300 border-sky-400/25",
    };
  }

  // Daylight Peak (10 AM - 4 PM) — Luminous white/sunny light sheen over sunlit slate matching hero-day.jpg
  if (currentHour >= 10 && currentHour < 16) {
    return {
      period: "afternoon",
      label: "Daylight",
      isDaytime: true,
      shellBg: "linear-gradient(150deg, #27303c 0%, #1a212b 48%, #11161d 100%)",
      sidebarBg: "rgba(20, 26, 34, 0.86)",
      headerBg: "rgba(24, 31, 40, 0.72)",
      panelBg: "rgba(24, 30, 39, 0.70)",
      panelBorder: "rgba(255, 255, 255, 0.17)",
      atmosphere:
        "radial-gradient(ellipse 96% 86% at 86% 2%, rgba(255, 255, 255, 0.24), rgba(224, 242, 254, 0.14) 40%, rgba(254, 245, 212, 0.08) 68%, transparent 86%)",
      heroScrimRight:
        "linear-gradient(to right, rgba(20, 26, 34, 0.86) 0%, rgba(20, 26, 34, 0.48) 44%, rgba(255, 255, 255, 0.08) 100%)",
      heroScrimBottom:
        "linear-gradient(to top, rgba(22, 28, 36, 0.96) 0%, rgba(22, 28, 36, 0) 56%, rgba(255, 255, 255, 0.08) 100%)",
      badgeClass: "bg-white/14 text-slate-50 border-white/25",
    };
  }

  // Golden Hour (4 PM - 7 PM) — Warm sunset amber-rose glow
  if (currentHour >= 16 && currentHour < 19) {
    return {
      period: "sunset",
      label: "Golden Hour",
      isDaytime: true,
      shellBg: "linear-gradient(155deg, #211618 0%, #15141c 52%, #0e1017 100%)",
      sidebarBg: "rgba(18, 14, 18, 0.88)",
      headerBg: "rgba(24, 17, 21, 0.78)",
      panelBg: "rgba(30, 24, 30, 0.74)",
      panelBorder: "rgba(253, 186, 116, 0.16)",
      atmosphere:
        "radial-gradient(ellipse 90% 80% at 84% 0%, rgba(251, 146, 60, 0.27), rgba(244, 63, 94, 0.12) 45%, transparent 78%)",
      badgeClass: "bg-orange-400/15 text-orange-200 border-orange-400/30",
    };
  }

  // Dusk (7 PM - 9 PM) — Twilight indigo dark
  if (currentHour >= 19 && currentHour < 21) {
    return {
      period: "evening",
      label: "Dusk",
      isDaytime: false,
      shellBg: "linear-gradient(160deg, #12121f 0%, #0d0d16 55%, #09090f 100%)",
      sidebarBg: "rgba(12, 12, 18, 0.9)",
      headerBg: "rgba(15, 15, 23, 0.84)",
      panelBg: "rgba(20, 20, 31, 0.82)",
      panelBorder: "rgba(165, 180, 252, 0.13)",
      atmosphere:
        "radial-gradient(ellipse 85% 75% at 84% 0%, rgba(129, 140, 248, 0.20), rgba(139, 92, 246, 0.09) 46%, transparent 78%)",
      badgeClass: "bg-indigo-400/15 text-indigo-200 border-indigo-400/25",
    };
  }

  // Night (9 PM - 5 AM) — Crisp deep obsidian with moonlight accent
  return {
    period: "night",
    label: "Night",
    isDaytime: false,
    shellBg: "linear-gradient(160deg, #0b0d14 0%, #09090d 60%, #07070a 100%)",
    sidebarBg: "rgba(10, 10, 14, 0.94)",
    headerBg: "rgba(11, 12, 17, 0.86)",
    panelBg: "rgba(16, 17, 23, 0.86)",
    panelBorder: "rgba(255, 255, 255, 0.09)",
    atmosphere:
      "radial-gradient(ellipse 85% 75% at 84% 0%, rgba(148, 163, 184, 0.18), rgba(71, 85, 105, 0.07) 48%, transparent 78%)",
    badgeClass: "bg-slate-400/12 text-slate-200 border-slate-400/25",
  };
}
