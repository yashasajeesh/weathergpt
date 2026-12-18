import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";

export default function WeatherChart({ hourlyData, hourlyItems, unit = "C" }) {
  const toUnit = (val) => {
    if (val === null || val === undefined || Number.isNaN(Number(val))) return null;
    const n = Number(val);
    return unit === "F" ? Math.round((n * 9) / 5 + 32) : Math.round(n);
  };

  let chartData = [];

  if (Array.isArray(hourlyItems) && hourlyItems.length > 0) {
    chartData = hourlyItems.slice(0, 24).map((item) => {
      const rawTemp =
        item.temp_c !== undefined && item.temp_c !== null
          ? item.temp_c
          : Number.parseInt(item.temp, 10);
      const rainNum =
        item.rain_prob !== undefined && item.rain_prob !== null
          ? item.rain_prob
          : Number.parseInt(item.rain, 10) || 0;
      return {
        time: item.time,
        temperature: Number.isFinite(rawTemp) ? toUnit(rawTemp) : null,
        rainChance: rainNum,
      };
    });
  } else if (Array.isArray(hourlyData?.time) && hourlyData.time.length > 0) {
    chartData = hourlyData.time.slice(0, 24).map((time, i) => ({
      time: typeof time === "string" ? time.slice(11, 16) : `${i}h`,
      temperature: toUnit(hourlyData.temperature_2m?.[i]),
      rainChance: hourlyData.precipitation_probability?.[i] ?? 0,
    }));
  }

  if (chartData.length === 0) return null;

  return (
    <div className="bg-[#0d1424]/75 border border-white/10 rounded-3xl p-6 backdrop-blur-2xl shadow-xl">
      <p className="text-slate-200 text-sm font-semibold mb-1">Next 24 Hours Trend</p>
      <p className="text-[11px] text-slate-400 mb-4">
        Temperature (°{unit}) and precipitation probability (%)
      </p>
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={chartData}>
          <CartesianGrid stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
          <XAxis dataKey="time" stroke="rgba(255,255,255,0.45)" fontSize={10} />
          <YAxis stroke="rgba(255,255,255,0.45)" fontSize={10} />
          <Tooltip
            contentStyle={{
              background: "rgba(10,14,24,0.92)",
              backdropFilter: "blur(10px)",
              border: "1px solid rgba(255,255,255,0.15)",
              borderRadius: "12px",
              fontSize: "12px",
            }}
            labelStyle={{ color: "#fff" }}
          />
          <Legend wrapperStyle={{ fontSize: "11px", color: "#fff" }} />
          <Line
            type="monotone"
            dataKey="temperature"
            stroke="#fbbf24"
            strokeWidth={2}
            dot={false}
            name={`Temp (°${unit})`}
          />
          <Line
            type="monotone"
            dataKey="rainChance"
            stroke="#38bdf8"
            strokeWidth={2}
            dot={false}
            name="Rain %"
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
