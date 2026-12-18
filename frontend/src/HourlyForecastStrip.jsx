import React, { useId, useMemo } from "react";
import { Clock, ChevronRight } from "lucide-react";
import { WeatherIcon } from "./WeatherIcon";

function parseClockMinutes(str) {
  if (!str || typeof str !== "string") return null;
  const clean = str.trim();
  const m12 = clean.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (m12) {
    let h = parseInt(m12[1], 10);
    const m = parseInt(m12[2], 10);
    const mod = m12[3].toUpperCase();
    if (mod === "PM" && h < 12) h += 12;
    if (mod === "AM" && h === 12) h = 0;
    return h * 60 + m;
  }
  const m24 = clean.match(/(\d{1,2}):(\d{2})/);
  if (m24) {
    const h = parseInt(m24[1], 10);
    const m = parseInt(m24[2], 10);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) return h * 60 + m;
  }
  return null;
}

function formatTempShort(valC, unit) {
  if (valC === null || valC === undefined || Number.isNaN(Number(valC))) return "--";
  const num = Number(valC);
  const converted = unit === "F" ? Math.round((num * 9) / 5 + 32) : Math.round(num);
  return `${converted}°`;
}

// Smooth cubic bezier spline (Catmull-Rom) connecting discrete points
function buildSmoothPath(points) {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

export default function HourlyForecastStrip({
  items = [],
  totalCount = 0,
  showFullHourly = false,
  onToggleExpand,
  unit = "C",
  sunrise,
  sunset,
  localHour = null,
}) {
  const uid = useId().replace(/:/g, "");
  const lineGradId = `hourly-line-${uid}`;
  const areaGradId = `hourly-area-${uid}`;

  const chartMeta = useMemo(() => {
    const count = items.length;
    if (count === 0) return null;

    const svgW = count * 100;
    const svgH = 84;
    const topPad = 24;
    const botPad = 14;
    const plotH = svgH - topPad - botPad;

    const temps = items
      .map((it) => (Number.isFinite(Number(it.temp_c)) ? Number(it.temp_c) : null))
      .filter((v) => v !== null);
    const minT = temps.length ? Math.min(...temps) : 0;
    const maxT = temps.length ? Math.max(...temps) : 10;
    const span = Math.max(2, maxT - minT);

    const points = items.map((it, idx) => {
      const raw = Number.isFinite(Number(it.temp_c)) ? Number(it.temp_c) : (minT + maxT) / 2;
      const ratio = (raw - minT) / span;
      const x = idx * 100 + 50;
      const y = topPad + (1 - ratio) * plotH;
      return { x, y, raw, item: it };
    });

    const linePath = buildSmoothPath(points);
    const areaPath =
      points.length > 0
        ? `${linePath} L ${points[points.length - 1].x.toFixed(2)} ${svgH} L ${points[0].x.toFixed(2)} ${svgH} Z`
        : "";

    // Compute Sunrise / Sunset vertical dashed markers inside the displayed hour window
    const markers = [];
    if (typeof localHour === "number" && localHour >= 0 && localHour <= 23 && count > 1) {
      const checkEvent = (timeStr, label) => {
        const mins = parseClockMinutes(timeStr);
        if (mins === null) return;
        const eventHourFloat = mins / 60;
        let offsetHours = eventHourFloat - localHour;
        if (offsetHours < -0.5) offsetHours += 24;
        if (offsetHours > 0.15 && offsetHours < count - 0.85) {
          const pct = ((offsetHours + 0.5) / count) * 100;
          markers.push({ label, time: timeStr, pct });
        }
      };
      checkEvent(sunrise, "Sunrise");
      checkEvent(sunset, "Sunset");
    }

    return { svgW, svgH, points, linePath, areaPath, markers, count };
  }, [items, sunrise, sunset, localHour]);

  if (!chartMeta || items.length === 0) return null;

  const { svgW, svgH, points, linePath, areaPath, markers, count } = chartMeta;
  const minTrackWidth = showFullHourly ? count * 70 : Math.max(760, count * 64);

  return (
    <div className="py-6 border-t border-white/[0.1]">
      <div className="flex items-center justify-between mb-4">
        <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-200">
          <Clock className="w-3.5 h-3.5 text-sky-400" strokeWidth={1.85} />
          Hourly Forecast
        </span>
        {totalCount > 12 && (
          <button
            type="button"
            onClick={onToggleExpand}
            className="text-[11px] font-medium text-slate-300 hover:text-white flex items-center gap-0.5 transition-colors cursor-pointer"
          >
            {showFullHourly ? "Show 12 Hours" : "Next 24 Hours"}
            <ChevronRight
              className={`w-3.5 h-3.5 transition-transform ${showFullHourly ? "rotate-90" : ""}`}
            />
          </button>
        )}
      </div>

      <div className="overflow-x-auto scrollbar-none -mx-1 px-1 pb-1">
        <div className="relative" style={{ minWidth: `${minTrackWidth}px` }}>
          {/* Frosted highlight pill wrapping the "Now" column */}
          <div
            className="pointer-events-none absolute top-0 bottom-0 left-0 rounded-xl bg-white/[0.06] border border-white/[0.14] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
            style={{ width: `${100 / count}%` }}
          />

          {/* Vertical dashed Sunrise / Sunset marker lines */}
          {markers.map((m) => (
            <div
              key={`${m.label}-${m.time}`}
              style={{ left: `${m.pct}%` }}
              className="pointer-events-none absolute top-7 bottom-2 z-10 border-l border-dashed border-white/[0.22]"
            >
              <div className="pl-1.5 -mt-0.5 whitespace-nowrap leading-tight">
                <span className="block text-[9.5px] font-medium text-slate-300">{m.label}</span>
                <span className="block text-[9.5px] text-slate-400 tabular-nums">{m.time}</span>
              </div>
            </div>
          ))}

          {/* Top Row: Time labels */}
          <div
            className="grid relative z-10 pt-2.5 pb-1"
            style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
          >
            {items.map((item, idx) => (
              <div
                key={`t-${item.time}-${idx}`}
                className={`text-center text-[11px] tabular-nums whitespace-nowrap ${
                  idx === 0 ? "text-white font-semibold" : "text-slate-300"
                }`}
              >
                {item.time}
              </div>
            ))}
          </div>

          {/* Middle Row: Smooth Temperature Spline + Labels + Dots */}
          <div className="relative h-[88px] w-full my-1">
            {/* Curved gradient line & area */}
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              preserveAspectRatio="none"
              className="w-full h-full overflow-visible"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id={lineGradId} x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#38bdf8" />
                  <stop offset="52%" stopColor="#60a5fa" />
                  <stop offset="100%" stopColor="#818cf8" />
                </linearGradient>
                <linearGradient id={areaGradId} x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity="0.28" />
                  <stop offset="45%" stopColor="#38bdf8" stopOpacity="0.14" />
                  <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d={areaPath} fill={`url(#${areaGradId})`} />
              <path
                d={linePath}
                fill="none"
                stroke={`url(#${lineGradId})`}
                strokeWidth="2.5"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>

            {/* HTML overlay dots & floating crisp temperature labels (no SVG aspect distortion!) */}
            {points.map((pt, idx) => {
              const leftPct = (pt.x / svgW) * 100;
              const topPct = (pt.y / svgH) * 100;
              const isWarm = idx >= Math.floor(count * 0.55);
              return (
                <div
                  key={`p-${idx}`}
                  style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                >
                  <span
                    className={`absolute -top-6 text-[12.5px] tabular-nums whitespace-nowrap ${
                      idx === 0 ? "font-semibold text-white" : "font-medium text-slate-100"
                    }`}
                  >
                    {formatTempShort(pt.raw, unit)}
                  </span>
                  <span
                    className={`w-2.5 h-2.5 rounded-full ring-2 ring-[#0e1218]/90 ${
                      isWarm
                        ? "bg-indigo-300 shadow-[0_0_8px_rgba(129,140,248,0.65)]"
                        : "bg-sky-300 shadow-[0_0_8px_rgba(56,189,248,0.65)]"
                    }`}
                  />
                </div>
              );
            })}
          </div>

          {/* Bottom Row: Weather Icon + Mini Rain Progress Bar + Rain % */}
          <div
            className="grid relative z-10 pb-2.5 pt-1"
            style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
          >
            {items.map((item, idx) => {
              const prob = Math.min(100, Math.max(0, Number(item.rain_prob) || 0));
              return (
                <div
                  key={`b-${item.time}-${idx}`}
                  className="flex flex-col items-center gap-2"
                >
                  <WeatherIcon
                    condition={item.condition}
                    isDay={item.is_day}
                    className="w-4 h-4"
                  />
                  <div className="w-9 h-1 rounded-full bg-white/[0.12] overflow-hidden">
                    {prob > 0 && (
                      <div
                        style={{ width: `${Math.max(18, prob)}%` }}
                        className="h-full rounded-full bg-gradient-to-r from-sky-400 to-indigo-400"
                      />
                    )}
                  </div>
                  <span
                    className={`text-[10.5px] tabular-nums ${
                      prob >= 40
                        ? "text-sky-300 font-medium"
                        : prob > 0
                        ? "text-slate-300"
                        : "text-slate-500"
                    }`}
                  >
                    {prob}%
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
