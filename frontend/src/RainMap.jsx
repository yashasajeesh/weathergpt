// frontend/src/RainMap.jsx
import React, { useEffect, useState, useRef } from "react";
import { Play, Pause, Maximize2 } from "lucide-react";

export default function RainMap({ lat = 12.9716, lon = 77.5946, cityName = "Current City", onExpand }) {
  const [radarFrames, setRadarFrames] = useState([]);
  const [frameIdx, setFrameIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [imgError, setImgError] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    setImgError(false);
    fetch("https://api.rainviewer.com/public/weather-maps.json")
      .then((res) => res.json())
      .then((data) => {
        if (data?.radar?.past?.length) {
          // Compute tile coordinates for zoom level 4 for max compatibility
          const z = 4;
          const latNum = Number(lat) || 12.9716;
          const lonNum = Number(lon) || 77.5946;
          const x = Math.floor(((lonNum + 180) / 360) * Math.pow(2, z));
          const latRad = (latNum * Math.PI) / 180;
          const y = Math.floor(
            ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) *
              Math.pow(2, z)
          );

          const frames = data.radar.past.map(
            (f) => `${data.host}${f.path}/256/${z}/${x}/${y}/2/1_1.png`
          );
          setRadarFrames(frames);
        }
      })
      .catch(() => {});
  }, [lat, lon]);

  useEffect(() => {
    if (isPlaying && radarFrames.length > 0) {
      timerRef.current = setInterval(() => {
        setFrameIdx((prev) => (prev + 1) % radarFrames.length);
      }, 700);
    }
    return () => clearInterval(timerRef.current);
  }, [isPlaying, radarFrames]);

  return (
    <div className="bg-[#0d1424]/75 border border-white/10 rounded-3xl p-5 backdrop-blur-2xl shadow-xl flex flex-col justify-between transition-all">
      <div className="flex items-center justify-between text-xs text-slate-300 font-medium mb-3">
        <span className="flex items-center gap-1.5">🌧️ Rain Map</span>
        <button
          onClick={onExpand}
          className="text-slate-400 hover:text-white transition-colors"
          title="Fullscreen Map"
        >
          <Maximize2 className="w-3.5 h-3.5 cursor-pointer" />
        </button>
      </div>

      <div className="h-32 rounded-xl bg-[#090e18] relative overflow-hidden border border-white/5 flex items-center justify-center">
        {/* Subtle atmospheric base map radar grid */}
        <div className="absolute inset-0 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:12px_12px] opacity-40" />

        {radarFrames.length > 0 && !imgError ? (
          <img
            src={radarFrames[frameIdx]}
            alt="Live Radar"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover transition-opacity duration-300 relative z-10"
          />
        ) : (
          <div className="text-center z-10 px-2">
            <span className="text-xs text-slate-400 block">{cityName} Radar</span>
            <span className="text-[10px] text-slate-500">Live precipitation feed active</span>
          </div>
        )}

        <div className="absolute bottom-2 left-2 text-[10px] bg-black/60 backdrop-blur-sm px-2 py-0.5 rounded text-sky-400 font-mono z-20 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-ping inline-block" />
          ● Live Radar
        </div>
      </div>

      <div className="flex items-center justify-between mt-3 text-[10px] text-slate-400">
        <button
          onClick={() => setIsPlaying(!isPlaying)}
          className="text-slate-300 hover:text-white transition-colors p-1"
          title={isPlaying ? "Pause Radar" : "Play Radar"}
        >
          {isPlaying ? <Pause className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
        </button>
        <span className={frameIdx === 0 ? "text-sky-400 font-semibold" : ""}>Now</span>
        <span className={frameIdx === 1 ? "text-sky-400 font-semibold" : ""}>-30m</span>
        <span className={frameIdx === 2 ? "text-sky-400 font-semibold" : ""}>-1h</span>
        <span className={frameIdx >= 3 ? "text-sky-400 font-semibold" : ""}>-2h</span>
      </div>
    </div>
  );
}

