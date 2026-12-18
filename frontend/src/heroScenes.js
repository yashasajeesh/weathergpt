import heroMorning from "./assets/hero-morning.jpg";
import heroDay from "./assets/hero-day.jpg";
import heroSunset from "./assets/hero-sunset.jpg";
import heroNightClear from "./assets/hero-night-clear.jpg";
import heroNightCloudy from "./assets/hero-night-cloudy.jpg";
import heroRain from "./assets/hero-rain.jpg";

export function selectHeroScene({ period = "night", condition = "", isDay = 1 }) {
  const c = String(condition).toLowerCase();
  const daytime = isDay !== 0;

  if (period === "morning") return heroMorning;
  if (period === "sunset") return heroSunset;

  if (!daytime || period === "night" || period === "evening") {
    if (/rain|drizzle|shower|storm|thunder|overcast|cloud|fog|mist/.test(c)) {
      return heroNightCloudy;
    }
    return heroNightClear;
  }

  if (/rain|drizzle|shower|storm|thunder/.test(c)) {
    return heroRain;
  }

  return heroDay;
}

const COMPASS_DEG = {
  N: 0, NNE: 22.5, NE: 45, ENE: 67.5,
  E: 90, ESE: 112.5, SE: 135, SSE: 157.5,
  S: 180, SSW: 202.5, SW: 225, WSW: 247.5,
  W: 270, WNW: 292.5, NW: 315, NNW: 337.5,
};

export function windDirectionDegrees(windStr = "", fallbackDir = "") {
  const match = String(windStr).match(/\b(NNE|NNW|ENE|ESE|SSE|SSW|WNW|WSW|NE|NW|SE|SW|N|E|S|W)\b/i);
  const key = (match?.[1] || fallbackDir || "").toUpperCase();
  return COMPASS_DEG[key] ?? 0;
}

export function buildHeroBadgeLabel(condition = "", isDay = 1, period = "day") {
  const c = String(condition).trim();
  const suffix =
    period === "morning"
      ? "Morning"
      : period === "sunset"
      ? "Evening"
      : period === "evening"
      ? "Dusk"
      : isDay === 0
      ? "Night"
      : "Day";
  if (!c) return suffix;
  if (c.toLowerCase().includes(suffix.toLowerCase())) return c;
  return `${c} ${suffix}`;
}
