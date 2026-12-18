import { useEffect, useState } from "react";
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";

function RecenterMap({ lat, lon }) {
  const map = useMap();

  useEffect(() => {
    map.setView([lat, lon], map.getZoom() || 7, { animate: true });
    const t = setTimeout(() => {
      map.invalidateSize();
    }, 100);
    return () => clearTimeout(t);
  }, [map, lat, lon]);

  return null;
}

export default function WeatherMap({ location }) {
  const [radarTileUrl, setRadarTileUrl] = useState(null);
  const [radarTime, setRadarTime] = useState("");
  const [showRadar, setShowRadar] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    fetch("https://api.rainviewer.com/public/weather-maps.json", {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const past = data?.radar?.past;
        if (Array.isArray(past) && past.length > 0 && data.host) {
          const latest = past[past.length - 1];
          // Universal Blue (scheme 2), capped at maxNativeZoom 7 per RainViewer public API
          setRadarTileUrl(`${data.host}${latest.path}/256/{z}/{x}/{y}/2/1_1.png`);
          if (latest.time) {
            setRadarTime(
              new Date(latest.time * 1000).toLocaleTimeString([], {
                hour: "numeric",
                minute: "2-digit",
              })
            );
          }
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  if (!location) return null;

  const lat = Number.isFinite(Number(location.lat)) ? Number(location.lat) : 12.9716;
  const lon = Number.isFinite(Number(location.lon)) ? Number(location.lon) : 77.5946;

  return (
    <div className="w-full h-full min-h-[460px] rounded-xl overflow-hidden relative bg-[#0b0b0e]">
      <div className="absolute top-3 right-3 z-[1000] flex items-center gap-2">
        {radarTime && showRadar && (
          <span className="px-2.5 py-1.5 rounded-lg text-[11px] text-zinc-300 bg-[#09090b]/85 border border-white/[0.08] backdrop-blur-md tabular-nums">
            Radar · {radarTime}
          </span>
        )}
        {radarTileUrl && (
          <button
            type="button"
            onClick={() => setShowRadar((prev) => !prev)}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-medium border transition cursor-pointer backdrop-blur-md ${
              showRadar
                ? "bg-zinc-100 text-zinc-900 border-white/20 hover:bg-white"
                : "bg-[#09090b]/85 text-zinc-300 border-white/[0.1] hover:text-white"
            }`}
          >
            {showRadar ? "Precipitation On" : "Precipitation Off"}
          </button>
        )}
      </div>

      <MapContainer
        center={[lat, lon]}
        zoom={7}
        minZoom={2}
        maxZoom={15}
        style={{ height: "100%", width: "100%" }}
      >
        {/* Keyless OpenStreetMap tiles themed dark via CSS .dark-osm-tiles */}
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution="&copy; OpenStreetMap contributors"
          className="dark-osm-tiles"
          maxZoom={19}
        />
        {showRadar && radarTileUrl && (
          <TileLayer
            url={radarTileUrl}
            opacity={0.62}
            zIndex={500}
            maxNativeZoom={7}
            maxZoom={15}
          />
        )}
        <CircleMarker
          center={[lat, lon]}
          radius={6}
          pathOptions={{
            color: "#ffffff",
            weight: 2,
            fillColor: "#09090b",
            fillOpacity: 0.9,
          }}
        >
          <Popup>
            <div className="text-zinc-900 font-medium text-xs">
              {location.name}
              {location.country ? `, ${location.country}` : ""}
            </div>
          </Popup>
        </CircleMarker>
        <RecenterMap lat={lat} lon={lon} />
      </MapContainer>
    </div>
  );
}
