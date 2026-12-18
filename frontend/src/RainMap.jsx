// frontend/src/RainMap.jsx
import React, { useEffect, useState, useRef } from "react";
import { Play, Pause, Maximize2, Radar } from "lucide-react";

function latLonToTile(lat, lon, z) {
  const clampedLat = Math.max(-85, Math.min(85, Number(lat) || 0));
  const lonNum = Number(lon) || 0;
  const n = Math.pow(2, z);
  const x = Math.floor((((lonNum + 180) / 360) * n + n) % n);
  const latRad = (clampedLat * Math.PI) / 180;
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n
  );
  return { x, y: Math.max(0, Math.min(n - 1, y)) };
}

function latLonToTilePercent(lat, lon, z) {
  const clampedLat = Math.max(-85, Math.min(85, Number(lat) || 0));
  const lonNum = Number(lon) || 0;
  const n = Math.pow(2, z);
  const xf = (((lonNum + 180) / 360) * n + n) % n;
  const latRad = (clampedLat * Math.PI) / 180;
  const yf =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return {
    left: `${(xf - Math.floor(xf)) * 100}%`,
    top: `${(yf - Math.floor(yf)) * 100}%`,
  };
}

function formatOffsetLabel(frameTime, nowSec) {
  if (!frameTime) return "";
  const diffMin = Math.round((nowSec - frameTime) / 60);
  if (diffMin <= 5) return "Now";
  if (diffMin < 60) return `-${diffMin}m`;
  const hrs = Math.round((diffMin / 60) * 10) / 10;
  return `-${hrs}h`;
}

export default function RainMap({
  lat = 12.9716,
  lon = 77.5946,
  cityName = "Current City",
  onExpand,
}) {
  const [radarFrames, setRadarFrames] = useState([]);
  const [frameIdx, setFrameIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [failedSrc, setFailedSrc] = useState(null);
  const [baseTileFailed, setBaseTileFailed] = useState(false);
  const timerRef = useRef(null);

  // Zoom 5 keeps RainViewer well under the public API's level 7 cap while showing regional context
  const z = 5;
  const { x, y } = latLonToTile(lat, lon, z);
  const markerPos = latLonToTilePercent(lat, lon, z);
  // Keyless OpenStreetMap base tile styled via CSS .dark-osm-tiles
  const baseTileUrl = `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;

  useEffect(() => {
    const controller = new AbortController();

    fetch("https://api.rainviewer.com/public/weather-maps.json", {
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error("Radar metadata unavailable");
        return res.json();
      })
      .then((data) => {
        const past = data?.radar?.past;
        if (Array.isArray(past) && past.length > 0 && data.host) {
          const recent = past.slice(-8);
          const nowSec = recent[recent.length - 1]?.time || Math.floor(Date.now() / 1000);
          const tile = latLonToTile(lat, lon, z);
          const frames = recent.map((f) => ({
            // Color scheme 2 = Universal Blue (supported by RainViewer public API)
            url: `${data.host}${f.path}/256/${z}/${tile.x}/${tile.y}/2/1_1.png`,
            time: f.time,
            label: formatOffsetLabel(f.time, nowSec),
          }));
          setRadarFrames(frames);
          setFrameIdx(frames.length - 1);
          setFailedSrc(null);
        }
      })
      .catch(() => {
        // Silently degrade to base map when radar API is unreachable
      });

    return () => controller.abort();
  }, [lat, lon]);

  useEffect(() => {
    if (isPlaying && radarFrames.length > 1) {
      timerRef.current = setInterval(() => {
        setFrameIdx((prev) => (prev + 1) % radarFrames.length);
      }, 950);
    }
    return () => clearInterval(timerRef.current);
  }, [isPlaying, radarFrames]);

  const safeIdx = radarFrames.length > 0 ? frameIdx % radarFrames.length : 0;
  const activeFrame = radarFrames[safeIdx];
  const imgError = activeFrame ? failedSrc === activeFrame.url : false;

  const stageIndices =
    radarFrames.length >= 4
      ? [
          0,
          Math.floor((radarFrames.length - 1) * 0.33),
          Math.floor((radarFrames.length - 1) * 0.66),
          radarFrames.length - 1,
        ]
      : radarFrames.map((_, idx) => idx);

  return (
    <div className="panel rounded-2xl p-4 flex flex-col">
      <div className="flex items-center justify-between mb-3">
        <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-200">
          <Radar className="w-3.5 h-3.5 text-sky-400" strokeWidth={1.8} />
          Radar
        </span>
        {onExpand && (
          <button
            type="button"
            onClick={onExpand}
            className="text-slate-300 hover:text-white transition-colors cursor-pointer"
            title="Expand map"
            aria-label="Expand map"
          >
            <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.8} />
          </button>
        )}
      </div>

      <div
        onClick={onExpand}
        className={`h-40 xl:h-48 rounded-xl bg-[#0d1117] relative overflow-hidden border border-white/[0.12] flex items-center justify-center ${
          onExpand ? "cursor-pointer group" : ""
        }`}
      >
        {!baseTileFailed && (
          <img
            src={baseTileUrl}
            alt={`Map of ${cityName}`}
            onError={() => setBaseTileFailed(true)}
            className="absolute inset-0 w-full h-full object-cover dark-osm-tiles opacity-95 pointer-events-none"
          />
        )}

        {activeFrame && !imgError && (
          <img
            src={activeFrame.url}
            alt={`Precipitation radar for ${cityName}`}
            onError={() => setFailedSrc(activeFrame.url)}
            className="w-full h-full object-cover transition-opacity duration-300 relative z-10 opacity-90 pointer-events-none"
          />
        )}

        {/* Crisp high-contrast location marker dot */}
        <div
          style={{ left: markerPos.left, top: markerPos.top }}
          className="absolute -translate-x-1/2 -translate-y-1/2 z-20 pointer-events-none"
        >
          <span className="block w-3 h-3 rounded-full bg-sky-300 ring-4 ring-sky-400/30 border border-white" />
        </div>

        {/* Crisp bottom-left timestamp */}
        <div className="absolute bottom-2 left-2 text-[10px] bg-black/75 backdrop-blur-sm px-2 py-0.5 rounded-md text-slate-100 font-medium tabular-nums z-20 border border-white/15">
          {activeFrame ? activeFrame.label : "No radar"}
        </div>

        {baseTileFailed && (!activeFrame || imgError) && (
          <span className="relative z-10 text-xs text-slate-300">{cityName}</span>
        )}
      </div>

      <div className="flex items-center justify-between mt-3 text-[11px] text-slate-400 tabular-nums">
        <button
          type="button"
          onClick={() => setIsPlaying((p) => !p)}
          className="text-slate-200 hover:text-white transition-colors p-0.5 cursor-pointer"
          title={isPlaying ? "Pause" : "Play"}
          aria-label={isPlaying ? "Pause radar playback" : "Play radar playback"}
        >
          {isPlaying ? (
            <Pause className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current" />
          )}
        </button>

        {stageIndices.length > 0 ? (
          stageIndices.map((idx, pos) => {
            const nextIdx = pos < stageIndices.length - 1 ? stageIndices[pos + 1] : Infinity;
            const isActive = safeIdx >= idx && safeIdx < nextIdx;
            return (
              <button
                key={`${idx}-${pos}`}
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setFrameIdx(idx);
                }}
                className={`cursor-pointer transition-colors ${
                  isActive ? "text-sky-300 font-semibold" : "text-slate-400 hover:text-slate-100"
                }`}
              >
                {radarFrames[idx]?.label || ""}
              </button>
            );
          })
        ) : (
          <>
            <span>-2h</span>
            <span>-1h</span>
            <span>-30m</span>
            <span className="text-sky-300 font-semibold">Now</span>
          </>
        )}
      </div>
    </div>
  );
}
