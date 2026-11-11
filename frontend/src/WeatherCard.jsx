import { convertTemp, convertSpeed, tempLabel, speedLabel } from "./unitUtils";

function getUvBadge(val) {
  if (val == null || val === undefined) return null;
  const num = Number(val);
  if (num < 3) return { label: "Low", color: "text-[#7DD8CC]" };
  if (num < 6) return { label: "Moderate", color: "text-[#E8A33D]" };
  if (num < 8) return { label: "High", color: "text-[#FF8A6B]" };
  return { label: "Very High", color: "text-[#FF6B6B]" };
}

function getAqiBadge(val) {
  if (val == null || val === undefined) return null;
  const num = Number(val);
  if (num <= 50) return { label: "Good", color: "text-[#7DD8CC]" };
  if (num <= 100) return { label: "Moderate", color: "text-[#E8A33D]" };
  if (num <= 150) return { label: "Sensitive", color: "text-[#FF9F68]" };
  if (num <= 200) return { label: "Unhealthy", color: "text-[#FF6B6B]" };
  return { label: "Hazardous", color: "text-[#E056FD]" };
}

export default function WeatherCard({ weatherInfo, reply, unit = "metric" }) {
  if (!weatherInfo) {
    return (
      <div className="glass rounded-3xl p-8 flex items-center justify-center min-h-[180px]">
        <p className="text-white/50 text-sm">Ask a question above to see live conditions.</p>
      </div>
    );
  }

  const { location, raw_weather } = weatherInfo;
  const temp = convertTemp(raw_weather.current.temperature_2m, unit);
  const wind = convertSpeed(raw_weather.current.wind_speed_10m, unit);
  const uv = raw_weather?.current?.uv_index;
  const aqiData = weatherInfo.aqi || raw_weather?.aqi;
  const aqi = aqiData?.us_aqi;
  const uvBadge = getUvBadge(uv);
  const aqiBadge = getAqiBadge(aqi);

  return (
    <div className="glass rounded-3xl p-6 sm:p-8">
      <div className="flex items-start justify-between flex-wrap gap-6">
        <div>
          <p className="text-white/50 text-xs uppercase tracking-wide mb-1">{location.name}, {location.country}</p>
          <p className="font-logo text-7xl font-light text-white leading-none">
            {temp}<span className="text-4xl align-top">{tempLabel(unit)}</span>
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-8 gap-y-3 font-mono-data text-sm">
          <div>
            <p className="text-white/40 text-xs">Humidity</p>
            <p className="text-[#7DD8CC] text-base">{raw_weather.current.relative_humidity_2m}%</p>
          </div>
          <div>
            <p className="text-white/40 text-xs">Wind</p>
            <p className="text-[#7DD8CC] text-base">{wind} {speedLabel(unit)}</p>
          </div>
          <div>
            <p className="text-white/40 text-xs">Rain (next hr)</p>
            <p className="text-[#7DD8CC] text-base">{raw_weather.hourly?.precipitation_probability?.[0] ?? 0}%</p>
          </div>
          <div>
            <p className="text-white/40 text-xs">Precipitation</p>
            <p className="text-[#7DD8CC] text-base">{raw_weather.current.precipitation} mm</p>
          </div>
          {uv !== undefined && uv !== null && (
            <div>
              <p className="text-white/40 text-xs">UV Index</p>
              <p className="text-base text-white">
                <span className="text-[#7DD8CC]">{uv}</span>
                {uvBadge && <span className={`text-xs ml-1.5 ${uvBadge.color}`}>({uvBadge.label})</span>}
              </p>
            </div>
          )}
          {aqi !== undefined && aqi !== null && (
            <div>
              <p className="text-white/40 text-xs">Air Quality (AQI)</p>
              <p className="text-base text-white">
                <span className="text-[#7DD8CC]">{aqi}</span>
                {aqiBadge && <span className={`text-xs ml-1.5 ${aqiBadge.color}`}>({aqiBadge.label})</span>}
              </p>
            </div>
          )}
        </div>
      </div>

      {reply && (
        <div className="mt-6 pt-6 border-t border-white/10">
          <p className="text-white/50 text-xs uppercase tracking-wide mb-2">AI Weather Analysis</p>
          <p className="text-white/90 text-sm leading-relaxed">{reply}</p>
        </div>
      )}
    </div>
  );
}
