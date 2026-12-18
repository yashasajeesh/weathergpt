import { useEffect, useState } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

function RecenterMap({ lat, lon }) {
  const map = useMap();

  useEffect(() => {
    map.setView([lat, lon], map.getZoom() || 10, { animate: true });
    const t = setTimeout(() => {
      map.invalidateSize();
    }, 100);
    return () => clearTimeout(t);
  }, [map, lat, lon]);

  return null;
}

export default function WeatherMap({ location }) {
  const [radarTileUrl, setRadarTileUrl] = useState(null);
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
          setRadarTileUrl(`${data.host}${latest.path}/256/{z}/{x}/{y}/2/1_1.png`);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  if (!location) return null;

  const lat = Number.isFinite(Number(location.lat)) ? Number(location.lat) : 12.9716;
  const lon = Number.isFinite(Number(location.lon)) ? Number(location.lon) : 77.5946;

  return (
    <div className="w-full h-full min-h-[420px] rounded-2xl overflow-hidden relative">
      {radarTileUrl && (
        <button
          type="button"
          onClick={() => setShowRadar((prev) => !prev)}
          className="absolute top-3 right-3 z-[1000] px-3 py-1.5 rounded-xl text-xs font-medium bg-[#0d1424]/90 border border-white/15 text-slate-100 hover:bg-sky-500/20 hover:border-sky-400/40 transition cursor-pointer backdrop-blur-md"
        >
          {showRadar ? "Hide Rain Radar" : "Show Rain Radar"}
        </button>
      )}
      <MapContainer
        center={[lat, lon]}
        zoom={10}
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          attribution="&copy; OpenStreetMap contributors &copy; CARTO"
        />
        {showRadar && radarTileUrl && (
          <TileLayer url={radarTileUrl} opacity={0.6} zIndex={500} />
        )}
        <Marker position={[lat, lon]}>
          <Popup>
            <div className="text-slate-900 font-semibold text-xs">
              {location.name}
              {location.country ? `, ${location.country}` : ""}
            </div>
          </Popup>
        </Marker>
        <RecenterMap lat={lat} lon={lon} />
      </MapContainer>
    </div>
  );
}
