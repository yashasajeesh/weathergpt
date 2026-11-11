// frontend/src/sunMoonUtils.js

// 1. Calculate daylight duration and live sun progress along the trajectory
export function getSunPosition(sunriseStr, sunsetStr) {
  if (!sunriseStr || !sunsetStr) return { daylight: "11h 30m", progress: 0.5, isDay: true };

  const parseTime = (str) => {
    try {
      const parts = str.trim().split(" ");
      if (parts.length === 2) {
        const [time, modifier] = parts;
        let [hours, minutes] = time.split(":").map(Number);
        if (modifier.toUpperCase() === "PM" && hours < 12) hours += 12;
        if (modifier.toUpperCase() === "AM" && hours === 12) hours = 0;
        const d = new Date();
        d.setHours(hours, minutes, 0, 0);
        return d;
      }
      const [hours, minutes] = str.split(":").map(Number);
      const d = new Date();
      d.setHours(hours || 6, minutes || 0, 0, 0);
      return d;
    } catch {
      return new Date();
    }
  };

  const now = new Date();
  const rise = parseTime(sunriseStr);
  const set = parseTime(sunsetStr);

  const totalDaylightMs = Math.max(1, set - rise);
  const daylightHours = Math.floor(totalDaylightMs / (1000 * 60 * 60));
  const daylightMins = Math.floor((totalDaylightMs % (1000 * 60 * 60)) / (1000 * 60));

  let progress = 0;
  let isDay = true;
  if (now < rise) {
    progress = 0;
    isDay = false;
  } else if (now > set) {
    progress = 1;
    isDay = false;
  } else {
    progress = Math.min(1, Math.max(0, (now - rise) / totalDaylightMs));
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
  const knownNewMoon = new Date(Date.UTC(2023, 0, 21, 20, 53)); // Reference new moon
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
  const val = Number(aqi) || 0;
  if (val <= 50) return "Safe and healthy to be outdoors.";
  if (val <= 100) return "Acceptable air quality. Unusually sensitive people should limit prolonged exertion.";
  if (val <= 150) return "Unhealthy for sensitive groups. Reduce strenuous outdoor exercise.";
  if (val <= 200) return "Unhealthy air quality. Wear an N95 mask and close windows.";
  return "Hazardous air quality. Avoid all outdoor activities.";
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

// 5. Determines phase of day based on current hour or sunrise/sunset timestamps
export function getTimeOfDayTheme(sunriseStr, sunsetStr, timeStr) {
  let currentHour = new Date().getHours(); // 0 - 23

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

