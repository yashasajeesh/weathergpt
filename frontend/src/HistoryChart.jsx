import { useState } from "react";
import axios from "axios";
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
import { API_BASE_URL } from "./config";

export default function HistoryChart({ cityName, unit = "C" }) {
  const [historyData, setHistoryData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");

  const toUnit = (val) => {
    if (val === null || val === undefined || Number.isNaN(Number(val))) return null;
    const n = Number(val);
    return unit === "F" ? Math.round((n * 9) / 5 + 32) : Math.round(n * 10) / 10;
  };

  const loadHistory = async () => {
    if (!cityName) return;
    setLoading(true);
    setVisible(true);
    setError("");
    try {
      const response = await axios.get(`${API_BASE_URL}/history`, {
        params: { city: cityName, days: 30 },
        timeout: 12000,
      });
      if (response.data?.error) {
        setError(response.data.error);
        setHistoryData(null);
      } else if (response.data?.history?.daily?.time?.length) {
        setHistoryData(response.data.history);
      } else {
        setError("No historical data available for this city.");
        setHistoryData(null);
      }
    } catch {
      setError("Couldn't load historical data. Make sure the backend server is running.");
      setHistoryData(null);
    } finally {
      setLoading(false);
    }
  };

  const daily = historyData?.daily;
  const chartData = Array.isArray(daily?.time)
    ? daily.time.map((date, i) => ({
        date: typeof date === "string" ? date.slice(5) : `D${i + 1}`,
        max: toUnit(daily.temperature_2m_max?.[i]),
        min: toUnit(daily.temperature_2m_min?.[i]),
        rain: daily.precipitation_sum?.[i] ?? 0,
      }))
    : [];

  return (
    <div className="bg-[#0d1424]/75 border border-white/10 rounded-3xl p-6 backdrop-blur-2xl shadow-xl">
      <div className="flex items-center justify-between mb-4">
        <div>
          <p className="text-slate-200 text-sm font-semibold">Last 30 Days Climate Trend</p>
          <p className="text-[11px] text-slate-400">
            Historical daily highs, lows, and rainfall for {cityName}
          </p>
        </div>
        {!visible && (
          <button
            type="button"
            onClick={loadHistory}
            className="text-xs px-3.5 py-1.5 rounded-full bg-sky-500/20 border border-sky-400/30 text-sky-300 hover:bg-sky-500/30 transition-colors cursor-pointer"
          >
            Load History
          </button>
        )}
      </div>

      {loading && <p className="text-slate-400 text-xs py-4">Loading historical data...</p>}
      {error && (
        <div className="flex items-center justify-between gap-3 py-2">
          <p className="text-amber-400 text-xs">{error}</p>
          <button
            type="button"
            onClick={loadHistory}
            className="text-xs px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 transition cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {chartData.length > 0 && (
        <ResponsiveContainer width="100%" height={240}>
          <LineChart data={chartData}>
            <CartesianGrid stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
            <XAxis dataKey="date" stroke="rgba(255,255,255,0.45)" fontSize={10} interval={2} />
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
              dataKey="max"
              stroke="#fbbf24"
              strokeWidth={2}
              dot={false}
              name={`Max °${unit}`}
            />
            <Line
              type="monotone"
              dataKey="min"
              stroke="#38bdf8"
              strokeWidth={2}
              dot={false}
              name={`Min °${unit}`}
            />
            <Line
              type="monotone"
              dataKey="rain"
              stroke="#a78bfa"
              strokeWidth={1.5}
              dot={false}
              name="Rain (mm)"
            />
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
