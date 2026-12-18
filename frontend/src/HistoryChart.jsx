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
      setError("Historical archive unavailable while the backend server is offline.");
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
    <div className="panel rounded-2xl p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.06em] font-medium text-zinc-400">
            30-Day History
          </p>
          <p className="text-xs text-zinc-500 mt-0.5">
            Daily highs, lows, and rainfall for {cityName}
          </p>
        </div>
        {!visible && (
          <button
            type="button"
            onClick={loadHistory}
            className="text-xs px-3 py-1.5 rounded-lg bg-white/[0.06] border border-white/[0.1] text-zinc-200 hover:bg-white/[0.1] transition-colors cursor-pointer"
          >
            Load archive
          </button>
        )}
      </div>

      {loading && <p className="text-zinc-500 text-xs py-4">Loading archive...</p>}
      {error && (
        <div className="flex items-center justify-between gap-3 py-2">
          <p className="text-amber-300/90 text-xs">{error}</p>
          <button
            type="button"
            onClick={loadHistory}
            className="text-xs px-3 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] text-zinc-200 transition cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {chartData.length > 0 && (
        <ResponsiveContainer width="100%" height={240}>
          <LineChart data={chartData}>
            <CartesianGrid stroke="rgba(255,255,255,0.05)" strokeDasharray="2 4" vertical={false} />
            <XAxis dataKey="date" stroke="#52525b" tick={{ fill: "#71717a", fontSize: 10 }} interval={2} axisLine={false} tickLine={false} />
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
              dataKey="max"
              stroke="#e4e4e7"
              strokeWidth={1.75}
              dot={false}
              name={`Max °${unit}`}
            />
            <Line
              type="monotone"
              dataKey="min"
              stroke="#71717a"
              strokeWidth={1.5}
              dot={false}
              name={`Min °${unit}`}
            />
            <Line
              type="monotone"
              dataKey="rain"
              stroke="#60a5fa"
              strokeWidth={1.25}
              strokeOpacity={0.8}
              dot={false}
              name="Rain (mm)"
            />
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
