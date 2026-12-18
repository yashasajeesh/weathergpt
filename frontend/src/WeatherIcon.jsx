import React from "react";
import {
  Sun,
  Moon,
  Cloud,
  CloudSun,
  CloudMoon,
  CloudRain,
  CloudDrizzle,
  CloudSnow,
  CloudLightning,
  CloudFog,
} from "lucide-react";

/**
 * Minimal, crisp Lucide-based weather glyph renderer (replaces OS emojis).
 * Accepts either a condition string (e.g. "Moderate Rain") or legacy emoji,
 * plus isDay (1 = day, 0 = night).
 */
export function WeatherIcon({ condition = "", isDay = 1, className = "w-5 h-5" }) {
  const c = String(condition).toLowerCase();
  const daytime = isDay !== 0;

  if (/thunder|storm|hail/.test(c)) {
    return <CloudLightning className={`${className} text-amber-300/90`} strokeWidth={1.6} />;
  }
  if (/snow|sleet|blizzard/.test(c)) {
    return <CloudSnow className={`${className} text-sky-200/90`} strokeWidth={1.6} />;
  }
  if (/drizzle/.test(c)) {
    return <CloudDrizzle className={`${className} text-sky-300/85`} strokeWidth={1.6} />;
  }
  if (/rain|shower/.test(c)) {
    return <CloudRain className={`${className} text-sky-300/90`} strokeWidth={1.6} />;
  }
  if (/fog|mist|haze|smoke/.test(c)) {
    return <CloudFog className={`${className} text-zinc-400`} strokeWidth={1.6} />;
  }
  if (/overcast/.test(c)) {
    return <Cloud className={`${className} text-zinc-400`} strokeWidth={1.6} />;
  }
  if (/partly|mostly cloudy|mainly clear|cloud/.test(c)) {
    return daytime ? (
      <CloudSun className={`${className} text-zinc-200`} strokeWidth={1.6} />
    ) : (
      <CloudMoon className={`${className} text-zinc-300`} strokeWidth={1.6} />
    );
  }
  if (/clear|sunny|fair/.test(c)) {
    return daytime ? (
      <Sun className={`${className} text-amber-300/90`} strokeWidth={1.6} />
    ) : (
      <Moon className={`${className} text-zinc-300`} strokeWidth={1.6} />
    );
  }

  return daytime ? (
    <CloudSun className={`${className} text-zinc-300`} strokeWidth={1.6} />
  ) : (
    <CloudMoon className={`${className} text-zinc-300`} strokeWidth={1.6} />
  );
}

/**
 * Precision SVG Moon Phase indicator (0 = new, 0.5 = full, 1 = new).
 */
export function MoonPhaseGlyph({ phase = 0.5, size = 18 }) {
  const r = size / 2 - 1;
  const cx = size / 2;
  const cy = size / 2;
  // Approximate crescent/gibbous shadow using ellipse rx
  const cos = Math.cos(phase * 2 * Math.PI);
  const rx = Math.abs(cos) * r;
  const waxing = phase <= 0.5;
  const outerSweep = waxing ? 1 : 0;
  const innerSweep = waxing ? (cos > 0 ? 0 : 1) : cos > 0 ? 1 : 0;
  const d = `M ${cx} ${cy - r} A ${r} ${r} 0 0 ${outerSweep} ${cx} ${cy + r} A ${rx} ${r} 0 0 ${innerSweep} ${cx} ${cy - r} Z`;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={cx} cy={cy} r={r} fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.16)" strokeWidth="0.75" />
      <path d={d} fill="#e4e4e7" />
    </svg>
  );
}
