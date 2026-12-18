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
    <div className="panel rounded-2xl p-6">
      <div className="mb-4">
        <p className="text-[11px] uppercase tracking-[0.06em] font-medium text-zinc-400">
          Next 24 Hours
        </p>
        <p className="text-xs text-zinc-500 mt-0.5">
          Temperature (°{unit}) and precipitation probability (%)
        </p>
      </div>
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={chartData}>
          <CartesianGrid stroke="rgba(255,255,255,0.05)" strokeDasharray="2 4" vertical={false} />
          <XAxis dataKey="time" stroke="#52525b" tick={{ fill: "#71717a", fontSize: 10 }} axisLine={false} tickLine={false} />
          <YAxis stroke="#52525b" tick={{ fill: "#71717a", fontSize: 10 }} axisLine={false} tickLine={false} width={32} />
          <Tooltip
            contentStyle={{
              background: "#121216",
              border: "1px solid rgba(255,255,255,0.1)",
              borderRadius: "10px",
              fontSize: "12px",
              boxShadow: "0 8px 24px rgba(0,0,0,0.45)",
            }}
            labelStyle={{ color: "#e4e4e7", marginBottom: 4 }}
          />
          <Legend wrapperStyle={{ fontSize: "11px", color: "#a1a1aa" }} />
          <Line
            type="monotone"
            dataKey="temperature"
            stroke="#f4f4f5"
            strokeWidth={1.75}
            dot={false}
            name={`Temp (°${unit})`}
          />
          <Line
            type="monotone"
            dataKey="rainChance"
            stroke="#60a5fa"
            strokeWidth={1.5}
            strokeOpacity={0.85}
            dot={false}
            name="Rain %"
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
