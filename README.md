# WeatherGPT ⛅

A modern, high-precision weather cockpit dashboard powered by **FastAPI**, **React**, **Vite**, **Tailwind CSS**, **Open-Meteo**, **RainViewer**, and **Groq Llama 3 AI**.

---

## 🚀 Key Features

- **Dark Glassmorphic UI:** Sleek, high-contrast 3-column cockpit design inspired by professional flight telemetry dashboards.
- **Unified Meteorological Pipeline:** Single-request data fetching aggregating:
  - Real-time temperature, condition, humidity, wind speed & direction, pressure, and visibility.
  - Next 12-hour precipitation and hourly temperature track.
  - 7-Day high/low forecast with rain probability.
  - Sun & Moon timing (sunrise, sunset, and daylight arc).
- **Live RainViewer Radar Map:** Real-time animated precipitation radar map with interactive 4-stage playback scrubber (`Now`, `-30m`, `-1h`, `-2h`).
- **Air Quality (AQI) & UV Index:** Live atmospheric telemetry from Open-Meteo with color-coded safety badges and pin markers on rainbow spectrum sliders.
- **30-Day Historical Trends:** Climate trends and historical daily maximum temperature bar charts powered by the Open-Meteo Archive API.
- **Interactive AI Weather Assistant:** Slide-over AI drawer powered by Groq Llama 3 providing real-time clothing, travel, and environmental advisories.
- **Dynamic Units (°C / °F):** Instant client-side unit toggle across current metrics, hourly forecast, and 7-day ranges.

---

## 🛠️ Architecture

```
weathergpt/
├── backend/
│   ├── main.py              # FastAPI endpoints (/weather, /api/weather-complete, /ask, /chat, /history)
│   ├── weather_service.py   # Open-Meteo & RainViewer data pipelines, geocoding & caching
│   ├── alerts_service.py    # Safety threshold evaluators (AQI, UV, extreme weather)
│   ├── llm_service.py       # Groq AI weather advisory & intent extraction
│   ├── cache.py             # In-memory TTL caching layer
│   └── requirements.txt     # Python dependencies (fastapi, uvicorn, httpx, groq, python-dotenv)
├── frontend/
│   ├── src/
│   │   ├── App.jsx              # Main dark dashboard layout with tab routing & AI drawer
│   │   ├── RainMap.jsx          # Live RainViewer radar player with playback scrubber
│   │   ├── WeatherDashboard.jsx # Full-featured standalone cockpit view
│   │   ├── WeatherMap.jsx       # Interactive OpenStreetMap / Leaflet radar view
│   │   ├── index.css            # Plus Jakarta Sans typography, tokens, & glass utilities
│   │   └── config.js            # API base URL configuration
│   └── package.json             # React 19, Lucide, Tailwind CSS, Leaflet
└── README.md
```

---

## 📦 Getting Started

### 1. Backend Setup

```powershell
# Navigate to backend directory
cd backend

# Create and activate a virtual environment
python -m venv venv
venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# (Optional) Add your Groq API key in backend/.env:
# GROQ_API_KEY=your_groq_api_key_here

# Launch FastAPI backend on port 8000
uvicorn main:app --reload --port 8000
```

Backend will be live at `http://127.0.0.1:8000`.

### 2. Frontend Setup

In a new terminal:

```powershell
# Navigate to frontend directory
cd frontend

# Install packages
npm install

# Start Vite dev server
npm run dev
```

Frontend will be live at `http://localhost:5173`.

---

## 📡 API Reference

| Endpoint | Method | Params | Description |
|---|---|---|---|
| `/weather` | `GET` | `city` (required) | Returns unified current, 12h hourly, 7-day forecast, AQI, UV, and 30-day history payload |
| `/api/weather-complete` | `GET` | `city`, `lat`, `lon` | Complete telemetry payload for coordinates or city lookup |
| `/ask` | `POST` | `{ query, city, role }` | Natural-language AI question-answering with Groq Llama 3 |
| `/history` | `GET` | `city`, `days` | Historical daily max/min temperatures and precipitation |
| `/chat` | `POST` | `{ message, role, language }` | Role-based weather explanation (General, Aviation, Marine, Agriculture) |

---

## 🧪 Build & Verification

```powershell
# Verify backend compilation
python -m py_compile backend/main.py backend/weather_service.py

# Verify frontend production build
npm --prefix frontend run build
```

