import asyncio
import os
import re
from typing import List, Optional
from dotenv import load_dotenv
from fastapi import FastAPI, APIRouter, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

load_dotenv()

from weather_service import (
    get_coordinates,
    get_weather,
    get_aqi,
    fetch_weather_and_metrics,
    get_aviation_data,
    get_marine_data,
    get_agriculture_data,
    get_historical_weather,
)
from llm_service import (
    extract_intent,
    explain_weather,
    get_groq_client,
    create_chat_completion,
    get_model_candidates,
)
from alerts_service import generate_alerts

app = FastAPI(title="WeatherGPT API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

router = APIRouter()


@router.get("/api/weather-complete")
@router.get("/weather-complete")
async def get_complete_weather(
    lat: float = 12.9716,
    lon: float = 77.5946,
    city: Optional[str] = None,
):
    city_name = "Bengaluru"
    country_name = "India"
    if city:
        try:
            geo = await get_coordinates(city)
            lat = geo["lat"]
            lon = geo["lon"]
            city_name = geo["name"]
            country_name = geo.get("country", "")
        except ValueError as e:
            raise HTTPException(status_code=404, detail=str(e))
        except Exception as e:
            raise HTTPException(status_code=502, detail=f"Geocoding lookup failed: {str(e)}")
    elif not (abs(lat - 12.9716) < 0.001 and abs(lon - 77.5946) < 0.001):
        city_name = f"Lat: {round(lat, 2)}"
        country_name = f"Lon: {round(lon, 2)}"

    try:
        data = await fetch_weather_and_metrics(lat, lon, city_name, country_name)
        return data
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Failed to fetch weather metrics: {str(e)}")


app.include_router(router)


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    message: str = ""
    query: str = ""
    city: Optional[str] = None
    weather_context: Optional[dict] = None
    history: Optional[List[ChatMessage]] = None
    role: str = "General"
    language: str = "English"
    is_followup: bool = False


LANGUAGE_MAP = {
    "English": "English",
    "en": "English",
    "ಕನ್ನಡ": "Kannada",
    "Kannada": "Kannada",
    "kn": "Kannada",
    "हिंदी": "Hindi",
    "Hindi": "Hindi",
    "hi": "Hindi",
}


def _build_remaining_day_briefing(ctx: dict, language: str = "English") -> str:
    lang = LANGUAGE_MAP.get(language, "English")
    city = (ctx or {}).get("city") or "your city"
    cond = (ctx or {}).get("condition") or "mixed conditions"
    temp = (ctx or {}).get("temperature")
    feels = (ctx or {}).get("apparent_temperature")
    humidity = (ctx or {}).get("humidity") or "--"
    wind = (ctx or {}).get("wind") or "--"
    aqi = (ctx or {}).get("aqi")
    uv = (ctx or {}).get("uv_index")
    hourly = (ctx or {}).get("hourly") or []

    next_temps = [h.get("temp_c") for h in hourly[:12] if h.get("temp_c") is not None]
    high_next = max(next_temps) if next_temps else temp
    low_next = min(next_temps) if next_temps else temp
    max_rain = max([h.get("rain_prob", 0) or 0 for h in hourly[:12]], default=0)

    if lang == "Kannada":
        parts = [f"{city} ನಲ್ಲಿ ಸದ್ಯ {temp}°C ({feels}°C ಅನುಭವ) ಮತ್ತು {cond} ಹವಾಮಾನವಿದೆ."]
        if high_next is not None and low_next is not None:
            parts.append(f"ಉಳಿದ ದಿನದಲ್ಲಿ ತಾಪಮಾನ {low_next}°C ಯಿಂದ {high_next}°C ನಡುವೆ ಇರಲಿದೆ.")
        parts.append(f"ತೇವಾಂಶ {humidity} ಮತ್ತು ಗಾಳಿ {wind} ವೇಗದಲ್ಲಿ ಬೀಸುತ್ತಿದೆ.")
        if max_rain >= 40:
            parts.append(f"ಮುಂದಿನ 12 ಗಂಟೆಗಳಲ್ಲಿ ಮಳೆ ಸಾಧ್ಯತೆ {max_rain}% — ಛತ್ರಿ ತೆಗೆದುಕೊಂಡು ಹೋಗಿ.")
        else:
            parts.append("ಸದ್ಯಕ್ಕೆ ಭಾರಿ ಮಳೆಯ ಸಾಧ್ಯತೆ ಕಡಿಮೆ.")
        if aqi is not None and aqi > 100:
            parts.append(f"ಗಾಳಿಯ ಗುಣಮಟ್ಟ {aqi} AQI — ಹೊರಗೆ ಹೆಚ್ಚು ಶ್ರಮದ ಕೆಲಸ ತಪ್ಪಿಸಿ.")
        elif uv is not None and uv >= 6:
            parts.append(f"UV ಸೂಚ್ಯಂಕ {uv} — ಸನ್‌ಸ್ಕ್ರೀನ್ ಬಳಸಿ.")
        elif temp is not None and temp >= 32:
            parts.append("ಹಗುರವಾದ ಬಟ್ಟೆ ಧರಿಸಿ ಮತ್ತು ಹೆಚ್ಚು ನೀರು ಕುಡಿಯಿರಿ.")
        elif temp is not None and temp <= 15:
            parts.append("ಬೆಚ್ಚಗಿನ ಜಾಕೆಟ್ ಅಥವಾ ಪದರಗಳ ಬಟ್ಟೆ ಧರಿಸಿ.")
        else:
            parts.append("ದಿನನಿತ್ಯದ ಓಡಾಟಕ್ಕೆ ಆರಾಮದಾಯಕ ಬಟ್ಟೆ ಸೂಕ್ತ.")
        return " ".join(parts)

    if lang == "Hindi":
        parts = [f"{city} में अभी तापमान {temp}°C (महसूस {feels}°C) और मौसम {cond} है।"]
        if high_next is not None and low_next is not None:
            parts.append(f"शेष दिन तापमान {low_next}°C से {high_next}°C के बीच रहने की उम्मीद है।")
        parts.append(f"नमी {humidity} और हवा की गति {wind} है।")
        if max_rain >= 40:
            parts.append(f"अगले 12 घंटों में बारिश की संभावना {max_rain}% तक है — छाता साथ रखें।")
        else:
            parts.append("फ़िलहाल भारी बारिश की संभावना कम है।")
        if aqi is not None and aqi > 100:
            parts.append(f"वायु गुणवत्ता {aqi} AQI है — बाहर ज़्यादा भारी व्यायाम से बचें।")
        elif uv is not None and uv >= 6:
            parts.append(f"UV इंडेक्स {uv} है — धूप में SPF 30+ सनस्क्रीन लगाएं।")
        elif temp is not None and temp >= 32:
            parts.append("हल्के सूती कपड़े पहनें और खूब पानी पिएं।")
        elif temp is not None and temp <= 15:
            parts.append("बाहर निकलते समय हल्की या गर्म जैकेट पहनें।")
        else:
            parts.append("आज के लिए आरामदायक हल्के कपड़े उपयुक्त रहेंगे।")
        return " ".join(parts)

    # English
    parts = [f"{city} is currently {cond.lower()} at {temp}°C (feels like {feels}°C) with {humidity} humidity and {wind} winds."]
    if high_next is not None and low_next is not None and high_next != low_next:
        parts.append(f"Expect temperatures between {low_next}°C and {high_next}°C over the next 12 hours.")
    if max_rain >= 40:
        parts.append(f"Rain chance peaks at {max_rain}% — carry an umbrella.")
    else:
        parts.append(f"Rain chances stay low (peak {max_rain}%).")
    if aqi is not None and aqi > 100:
        parts.append(f"AQI is elevated at {aqi}; limit strenuous outdoor activity.")
    elif uv is not None and uv >= 6:
        parts.append(f"UV is {uv} — apply SPF 30+ sunscreen midday.")
    elif temp is not None and temp >= 32:
        parts.append("Wear breathable clothes and stay hydrated.")
    elif temp is not None and temp <= 15:
        parts.append("Keep a jacket handy, especially after dusk.")
    else:
        parts.append("Light, comfortable layers suit the rest of the day.")
    return " ".join(parts)


def _build_local_advice(ctx: dict, user_msg: str = "", language: str = "English") -> str:
    """Intent-aware fallback response when Groq is unavailable or unconfigured."""
    lang = LANGUAGE_MAP.get(language, "English")
    q = (user_msg or "").strip().lower()
    if lang in ("Kannada", "Hindi") or re.search(r"\b(briefing|remaining\s+day|rest\s+of\s+the\s+day|summary)\b", q):
        return _build_remaining_day_briefing(ctx, lang)
    city = (ctx or {}).get("city") or "your location"
    cond = (ctx or {}).get("condition") or "mixed conditions"
    temp = (ctx or {}).get("temperature")
    feels = (ctx or {}).get("apparent_temperature")
    humidity = (ctx or {}).get("humidity")
    wind = (ctx or {}).get("wind")
    uv = (ctx or {}).get("uv_index")
    uv_label = (ctx or {}).get("uv_label") or ""
    aqi = (ctx or {}).get("aqi")
    aqi_label = (ctx or {}).get("aqi_label") or ""
    sunrise = (ctx or {}).get("sunrise")
    sunset = (ctx or {}).get("sunset")
    hourly = (ctx or {}).get("hourly") or []
    forecast = (ctx or {}).get("forecast") or []

    max_rain_12h = max(
        [h.get("rain_prob", 0) or 0 for h in hourly[:12]],
        default=0,
    )

    # 1. Greetings
    if re.fullmatch(r"(hi+|hello+|hey+|yo|hola|namaste|good\s+(morning|afternoon|evening))[!.?]*", q):
        temp_part = f" It's currently {temp}°C and {cond.lower()} in {city}." if temp is not None else ""
        return f"Hey! I'm WeatherGPT.{temp_part} Ask me about outfits, rain chances, air quality, UV, wind, or the week ahead."

    # 2. Thanks / bye
    if re.search(r"\b(thanks|thank you|thx|cheers)\b", q):
        return f"You're welcome! Let me know if you need anything else for {city}."
    if re.fullmatch(r"(bye|goodbye|see ya|later)[!.?]*", q):
        return "Take care and stay safe out there!"

    # 3. Outfit / clothing
    if re.search(r"\b(wear|outfit|cloth|jacket|coat|dress|shirt|sweater|hoodie)\b", q):
        if temp is None:
            return f"Check the current temperature in {city} and dress in comfortable layers."
        parts = [f"It's {temp}°C in {city} (feels like {feels if feels is not None else temp}°C) and {cond.lower()}."]
        if temp >= 32:
            parts.append("Go with light, breathable cotton or linen, sunglasses, and keep water handy.")
        elif temp >= 24:
            parts.append("Light, breathable everyday clothes work well; a t-shirt and light pants are comfortable.")
        elif temp >= 16:
            parts.append("Wear comfortable layers — a light shirt with a thin jacket or overshirt for the breeze.")
        elif temp >= 8:
            parts.append("A sweater or medium jacket over a base layer will keep you comfortable.")
        else:
            parts.append("Bundle up with a warm coat, layered knitwear, and a scarf or gloves.")
        if max_rain_12h >= 40:
            parts.append(f"Bring an umbrella too — rain probability reaches {max_rain_12h}% in the next 12 hours.")
        return " ".join(parts)

    # 4. Rain / umbrella
    if re.search(r"\b(rain|umbrella|shower|drizzle|wet|storm|precip)\b", q):
        if max_rain_12h >= 70:
            return f"High chance of rain in {city} — precipitation peaks at {max_rain_12h}% in the next 12 hours. Definitely carry an umbrella or rain jacket."
        if max_rain_12h >= 35:
            return f"Moderate chance of rain in {city}, peaking around {max_rain_12h}% over the next 12 hours. Keeping a compact umbrella handy is a smart call."
        return f"Rain looks unlikely in {city} over the next 12 hours (peak chance {max_rain_12h}%, currently {cond.lower()})."

    # 5. Air quality / running / outdoor exercise
    if re.search(r"\b(aqi|air|pollut|mask|run|jog|exercise|workout|outdoor|breath)\b", q):
        if aqi is None:
            return f"Live air quality data is currently unavailable for {city}."
        if aqi <= 50:
            return f"Air quality in {city} is {aqi} AQI ({aqi_label or 'Good'}) — great conditions for running or any outdoor activity."
        if aqi <= 100:
            return f"Air quality in {city} is {aqi} AQI ({aqi_label or 'Moderate'}). Fine for most people, though sensitive individuals should avoid heavy prolonged workouts."
        if aqi <= 150:
            return f"Air quality in {city} is {aqi} AQI ({aqi_label or 'Sensitive'}). Sensitive groups should move intense workouts indoors and others should limit strenuous outdoor exertion."
        return f"Air quality in {city} is unhealthy at {aqi} AQI ({aqi_label}). Avoid outdoor exercise and consider wearing an N95 mask outside."

    # 6. UV / sunscreen
    if re.search(r"\b(uv|sunscreen|spf|sunburn|tan)\b", q):
        if uv is None:
            return f"UV index data is currently unavailable for {city}."
        if uv <= 2:
            return f"UV index in {city} is {uv} ({uv_label or 'Low'}). Minimal sun protection is needed right now."
        if uv <= 5:
            return f"UV index in {city} is {uv} ({uv_label or 'Moderate'}). Wear SPF 30+ sunscreen and sunglasses during midday hours."
        return f"UV index in {city} is elevated at {uv} ({uv_label or 'High'}). Apply SPF 30+, wear a hat, and stick to shade around midday."

    # 7. Wind
    if re.search(r"\b(wind|breeze|gust|windy)\b", q):
        return f"Current winds in {city} are {wind or 'calm'} with {cond.lower()} skies at {temp}°C."

    # 8. Sunrise / sunset
    if re.search(r"\b(sunrise|sunset|sun\s+time|daylight|dark)\b", q):
        return f"In {city} today, sunrise is at {sunrise or '--'} and sunset is at {sunset or '--'}."

    # 9. Tomorrow / week / forecast
    if re.search(r"\b(tomorrow|week|7-day|forecast|next\s+days)\b", q) and len(forecast) > 1:
        tmrw = forecast[1]
        t_cond = (tmrw.get("condition") or "mixed conditions").lower()
        return f"Tomorrow ({tmrw.get('day')}) in {city}: {t_cond}, high of {tmrw.get('max_c')}°C and low of {tmrw.get('min_c')}°C" + (
            f" with {tmrw.get('rain')} rain chance." if tmrw.get("rain") else "."
        )

    # 10. Humidity / temperature / general briefing
    if re.search(r"\b(humid|sticky|muggy|dry|temp|hot|cold|warm|cool|weather|briefing|summary|today)\b", q):
        parts = [f"{city} is currently {cond.lower()} at {temp}°C"]
        if feels is not None:
            parts[0] += f" (feels like {feels}°C)."
        else:
            parts[0] += "."
        if humidity:
            parts.append(f"Humidity is {humidity}.")
        if wind:
            parts.append(f"Winds are {wind}.")
        if max_rain_12h >= 30:
            parts.append(f"Rain chance peaks at {max_rain_12h}% in the next 12 hours.")
        if aqi is not None and aqi > 100:
            parts.append(f"AQI is {aqi} ({aqi_label}).")
        return " ".join(parts)

    # Default concise response reflecting the actual city telemetry
    if temp is not None:
        return (
            f"I'm currently in offline fallback mode, so I can best help with live weather for {city} "
            f"({cond.lower()}, {temp}°C, humidity {humidity or '--'}, rain chance up to {max_rain_12h}%, "
            f"AQI {aqi if aqi is not None else '--'}). Try asking about outfits, rain, air quality, UV, wind, or tomorrow's forecast."
        )
    return "Search for a city first and ask me about outfits, rain chances, air quality, UV, wind, or tomorrow's forecast."


@app.get("/")
def read_root():
    return {
        "message": "WeatherGPT backend is running",
        "groq_configured": bool(os.getenv("GROQ_API_KEY", "").strip()),
        "models": get_model_candidates(),
    }


@app.post("/chat")
@app.post("/ask")
async def chat_with_weathergpt(req: ChatRequest):
    target_lang = LANGUAGE_MAP.get(req.language, "English")
    system_prompt = (
        "You are WeatherGPT, a friendly, sharp, concise weather assistant. "
        f"Respond ENTIRELY in {target_lang}. Do not mix English words unless they are proper nouns (like city names) or standard units (°C, km/h, AQI, UV). "
        "Reply naturally and specifically to what the user just asked — if they just say hi, greet them briefly without dumping stats. "
        "When asked for a briefing or about the remaining day, summarize how the rest of the day will unfold (temperature trend, rain chance), current conditions (humidity, wind, AQI, UV), and 1 practical suggestion in 2–4 concise sentences using concrete numbers. "
        "Do not use markdown headings or bullet lists."
    )

    ctx = req.weather_context or {}

    if not ctx and req.city and req.city.strip():
        try:
            coords = await get_coordinates(req.city.strip())
            ctx = await fetch_weather_and_metrics(
                coords["lat"], coords["lon"], coords["name"], coords["country"]
            )
        except Exception:
            ctx = {"city": req.city.strip()}

    context_str = ""
    if ctx:
        hourly = (ctx.get("hourly") or [])[:12]
        max_rain = max([h.get("rain_prob", 0) or 0 for h in hourly], default=0)
        hourly_summary = "; ".join(
            f"{h.get('time')}: {h.get('temp_c')}°C {h.get('condition', '')} rain {h.get('rain_prob', 0)}%"
            for h in hourly[:8]
        )
        forecast = (ctx.get("forecast") or [])[:7]
        forecast_summary = "; ".join(
            f"{d.get('day')}: {d.get('max_c')}°/{d.get('min_c')}° {d.get('condition', '')} rain {d.get('rain_prob', 0)}%"
            for d in forecast
        )
        context_str = (
            f"\nLive Weather Telemetry — City: {ctx.get('city')}, "
            f"Local Time: {ctx.get('time')}, "
            f"Temp: {ctx.get('temperature')}°C (Feels like: {ctx.get('apparent_temperature')}°C), "
            f"Condition: {ctx.get('condition')}, Humidity: {ctx.get('humidity')}, "
            f"Wind: {ctx.get('wind')}, Pressure: {ctx.get('pressure')}, "
            f"Visibility: {ctx.get('visibility')}, "
            f"Peak Rain Next 12h: {max_rain}%, "
            f"UV: {ctx.get('uv_index')} ({ctx.get('uv_label')}), "
            f"AQI: {ctx.get('aqi')} ({ctx.get('aqi_label')}), "
            f"Sunrise: {ctx.get('sunrise')}, Sunset: {ctx.get('sunset')}."
            + (f"\nRemaining Day Hourly: {hourly_summary}." if hourly_summary else "")
            + (f"\n7-Day Forecast: {forecast_summary}." if forecast_summary else "")
        )

    msg = (req.message or req.query or "").strip()
    if not msg:
        msg = "Give me a concise briefing of how the rest of the day will be, current conditions, and practical suggestions."

    if get_groq_client() is None:
        fallback = _build_local_advice(ctx, msg, target_lang)
        return {"response": fallback, "reply": fallback, "answer": fallback, "source": "fallback", "language": target_lang}

    llm_messages = [{"role": "system", "content": system_prompt + context_str}]
    if req.history:
        for h in req.history[-8:]:
            if h.role in ("user", "assistant") and h.content.strip():
                llm_messages.append({"role": h.role, "content": h.content.strip()})
    llm_messages.append({"role": "user", "content": msg})

    try:
        content, used_model = await asyncio.to_thread(
            create_chat_completion, llm_messages, 0.65, 360
        )
        return {
            "response": content,
            "reply": content,
            "answer": content,
            "model": used_model,
            "source": "groq",
            "language": target_lang,
        }
    except Exception as e:
        print(f"[Chat] Falling back to local intent responder: {e}")
        fallback = _build_local_advice(ctx, msg, target_lang)
        return {"response": fallback, "reply": fallback, "answer": fallback, "source": "fallback", "language": target_lang}


@app.get("/weather")
async def get_weather_by_city(city: str = Query(...)):
    if not city.strip():
        raise HTTPException(status_code=400, detail="City name is required")
    try:
        coords = await get_coordinates(city)
        return await fetch_weather_and_metrics(
            coords["lat"], coords["lon"], coords["name"], coords["country"]
        )
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@app.get("/history")
async def history(city: str = Query(...), days: int = Query(30, ge=1, le=365)):
    try:
        location = await get_coordinates(city)
    except ValueError:
        return {"error": f"City '{city}' not found"}
    except Exception:
        return {"error": "Couldn't reach the location service right now."}

    try:
        data = await get_historical_weather(location["lat"], location["lon"], days)
    except Exception:
        return {"error": "Couldn't fetch historical data right now. Please try again shortly."}
    return {"location": location, "history": data}


ROLE_DISCLAIMERS = {
    "General": None,
    "Agriculture": (
        "General weather guidance only. Plan irrigation, spraying, and field work alongside "
        "local soil moisture measurements and crop-specific agronomic advice."
    ),
    "Marine & Coastal": (
        "Informational coastal weather overview. Always verify official marine forecasts "
        "and harbor advisories before departing."
    ),
    "Aviation": (
        "Informational prototype only — do NOT use to replace official aviation weather systems, "
        "METAR/TAF reports, or pre-flight operational briefings."
    ),
    "Smart City": (
        "Risk indicators are derived from real-time meteorological telemetry. Confirm localized "
        "waterlogging and flood zones with official municipal GIS and emergency feeds."
    ),
}


def _normalize_role(role: str) -> str:
    r = (role or "General").strip().lower()
    if r.startswith("agri"):
        return "Agriculture"
    if r.startswith("marine") or r.startswith("coast"):
        return "Marine & Coastal"
    if r.startswith("avi"):
        return "Aviation"
    if "city" in r or "smart" in r:
        return "Smart City"
    return "General"


def _slice_raw_hourly_from_current(weather_data: dict, count: int = 12) -> list:
    curr = (weather_data or {}).get("current") or {}
    hourly = (weather_data or {}).get("hourly") or {}
    times = hourly.get("time") or []
    temps = hourly.get("temperature_2m") or []
    probs = hourly.get("precipitation_probability") or []
    uvs = hourly.get("uv_index") or []

    start_idx = 0
    curr_time = curr.get("time")
    if curr_time and len(curr_time) >= 13 and times:
        prefix = curr_time[:13]
        for idx, t in enumerate(times):
            if isinstance(t, str) and t.startswith(prefix):
                start_idx = idx
                break

    sliced = []
    for offset in range(count):
        i = start_idx + offset
        if i >= len(times):
            break
        raw_t = times[i]
        label = "Now" if offset == 0 else raw_t[11:16] if isinstance(raw_t, str) and len(raw_t) >= 16 else f"+{offset}h"
        sliced.append({
            "time": label,
            "temp_c": temps[i] if i < len(temps) else None,
            "rain_prob": probs[i] if i < len(probs) else 0,
            "uv_index": uvs[i] if i < len(uvs) else None,
        })
    return sliced


def _normalize_canonical_context(city: str, weather_context: Optional[dict], raw_weather: Optional[dict], aqi_current: Optional[dict]) -> dict:
    """Build a unified telemetry dict matching the frontend dashboard payload."""
    if weather_context and isinstance(weather_context, dict) and weather_context.get("temperature") is not None:
        hourly = (weather_context.get("hourly") or [])[:12]
        forecast = (weather_context.get("forecast") or [])[:7]
        return {
            "city": weather_context.get("city") or city,
            "country": weather_context.get("country") or "",
            "time": weather_context.get("time") or "",
            "temperature": weather_context.get("temperature"),
            "apparent_temperature": weather_context.get("apparent_temperature", weather_context.get("temperature")),
            "condition": weather_context.get("condition") or "Mixed conditions",
            "humidity": weather_context.get("humidity") or "--",
            "wind": weather_context.get("wind") or "--",
            "pressure": weather_context.get("pressure") or "--",
            "visibility": weather_context.get("visibility") or "--",
            "uv_index": weather_context.get("uv_index"),
            "uv_label": weather_context.get("uv_label") or "",
            "aqi": weather_context.get("aqi"),
            "aqi_label": weather_context.get("aqi_label") or "",
            "pm2_5": weather_context.get("pm2_5"),
            "pm10": weather_context.get("pm10"),
            "sunrise": weather_context.get("sunrise") or "--",
            "sunset": weather_context.get("sunset") or "--",
            "hourly": hourly,
            "forecast": forecast,
            "lat": weather_context.get("lat"),
            "lon": weather_context.get("lon"),
            "is_day": weather_context.get("is_day", 1),
        }

    curr = (raw_weather or {}).get("current") or {}
    aqi_c = aqi_current or {}
    hourly = _slice_raw_hourly_from_current(raw_weather, 12)
    vis_m = curr.get("visibility")
    vis_str = f"{round(vis_m / 1000, 1)} km" if vis_m is not None else "--"
    press = curr.get("surface_pressure")
    press_str = f"{round(press)} hPa" if press is not None else "--"
    hum = curr.get("relative_humidity_2m")
    wind_v = curr.get("wind_speed_10m")
    return {
        "city": city,
        "country": "",
        "time": curr.get("time") or "",
        "temperature": round(curr["temperature_2m"]) if curr.get("temperature_2m") is not None else None,
        "apparent_temperature": round(curr["apparent_temperature"]) if curr.get("apparent_temperature") is not None else (round(curr["temperature_2m"]) if curr.get("temperature_2m") is not None else None),
        "condition": "Mixed conditions",
        "humidity": f"{round(hum)}%" if hum is not None else "--",
        "wind": f"{round(wind_v)} km/h" if wind_v is not None else "--",
        "pressure": press_str,
        "visibility": vis_str,
        "uv_index": aqi_c.get("uv_index"),
        "uv_label": "",
        "aqi": round(aqi_c["us_aqi"]) if aqi_c.get("us_aqi") is not None else None,
        "aqi_label": "",
        "pm2_5": aqi_c.get("pm2_5"),
        "pm10": aqi_c.get("pm10"),
        "sunrise": "--",
        "sunset": "--",
        "hourly": hourly,
        "forecast": [],
    }


def _build_role_fallback(role: str, city: str, weather_data: dict, extra_data: dict, language: str = "English", canonical_ctx: Optional[dict] = None) -> str:
    ctx = canonical_ctx or _normalize_canonical_context(city, None, weather_data, None)
    lang = LANGUAGE_MAP.get(language, "English")
    c_name = ctx.get("city") or city
    temp = ctx.get("temperature")
    feels = ctx.get("apparent_temperature", temp)
    cond = (ctx.get("condition") or "mixed conditions").lower()
    hum = ctx.get("humidity") or "--"
    wind = ctx.get("wind") or "--"
    press = ctx.get("pressure") or "--"
    vis = ctx.get("visibility") or "--"
    uv = ctx.get("uv_index")
    uv_label = ctx.get("uv_label") or ""
    aqi = ctx.get("aqi")
    aqi_label = ctx.get("aqi_label") or ""
    pm25 = ctx.get("pm2_5")
    sunrise = ctx.get("sunrise") or "--"
    sunset = ctx.get("sunset") or "--"

    hourly = (ctx.get("hourly") or [])[:12]
    temps = [h.get("temp_c") for h in hourly if h.get("temp_c") is not None]
    low_12 = min(temps) if temps else temp
    high_12 = max(temps) if temps else temp
    peak_rain_item = max(hourly, key=lambda h: (h.get("rain_prob") or 0), default={"rain_prob": 0, "time": ""})
    max_rain = int(peak_rain_item.get("rain_prob") or 0)
    peak_rain_time = peak_rain_item.get("time") or ""

    forecast = ctx.get("forecast") or []
    tmrw = forecast[1] if len(forecast) > 1 else None
    wettest_day = max(forecast, key=lambda d: (d.get("rain_prob") or 0), default=None) if forecast else None
    is_storm = bool(re.search(r"thunder|storm|hail", cond))

    if lang == "Kannada":
        p1 = f"{c_name} ({role}): ಸದ್ಯ {temp}°C (ಅನುಭವ {feels}°C) ಮತ್ತು {cond} ಹವಾಮಾನವಿದೆ. ತೇವಾಂಶ {hum}, ವಾಯು ಒತ್ತಡ {press}, ದೃಶ್ಯತೆ {vis} ಹಾಗೂ ಗಾಳಿ {wind} ವೇಗದಲ್ಲಿ ಬೀಸುತ್ತಿದೆ."
        range_kn = f"ಮುಂದಿನ 12 ಗಂಟೆಗಳಲ್ಲಿ ತಾಪಮಾನ {low_12}°C ಯಿಂದ {high_12}°C ನಡುವೆ ಇರಲಿದೆ" if (low_12 is not None and high_12 is not None) else "ತಾಪಮಾನ ಸ್ಥಿರವಾಗಿರಲಿದೆ"
        rain_kn = f"ಮಳೆ ಸಾಧ್ಯತೆ {peak_rain_time} ವೇಳೆಗೆ ಗರಿಷ್ಠ {max_rain}% ತಲುಪಬಹುದು." if max_rain >= 30 else f"ಭಾರಿ ಮಳೆಯ ಸಾಧ್ಯತೆ ಕಡಿಮೆ (ಗರಿಷ್ಠ {max_rain}%)."
        p2 = f"{range_kn}; {rain_kn} ಸೂರ್ಯೋದಯ {sunrise}, ಸೂರ್ಯಾಸ್ತ {sunset}."
        aqi_kn = f"ಗಾಳಿಯ ಗುಣಮಟ್ಟ {aqi} AQI ({aqi_label})" if aqi is not None else "ಗಾಳಿಯ ಗುಣಮಟ್ಟದ ಮಾಹಿತಿ ಲಭ್ಯವಿಲ್ಲ"
        uv_kn = f"UV ಸೂಚ್ಯಂಕ {uv} ({uv_label})" if uv is not None else "UV ಮಾಹಿತಿ ಲಭ್ಯವಿಲ್ಲ"
        p3 = f"{aqi_kn}; {uv_kn}. {('ಹೊರಗಿನ ಶ್ರಮದ ಕೆಲಸಗಳನ್ನು ಮಿತಿಗೊಳಿಸಿ.' if (aqi is not None and aqi > 100) else 'ಸದ್ಯಕ್ಕೆ ಗಾಳಿಯ ಗುಣಮಟ್ಟ ಸಹ್ಯವಾಗಿದೆ.')}"
        tmrw_kn = f" ನಾಳೆ ({tmrw.get('day')}): {tmrw.get('min_c')}°C–{tmrw.get('max_c')}°C." if tmrw else ""
        role_note_kn = (
            " ವಾಯುಯಾನ ಎಚ್ಚರಿಕೆ: ಇದು ಮಾಹಿತಿ ಪ್ರೋಟೋಟೈಪ್ ಮಾತ್ರ; ಅಧಿಕೃತ METAR/TAF ವರದಿಗಳನ್ನೇ ಅನುಸರಿಸಿ."
            if role == "Aviation"
            else (" ಮಳೆಗೆ ಅನುಗುಣವಾಗಿ ಕ್ಷೇತ್ರ ಕಾರ್ಯ ಮತ್ತು ನೀರಾವರಿ ಯೋಜಿಸಿ." if role == "Agriculture"
                  else (" ಹೊರಡುವ ಮೊದಲು ಅಧಿಕೃತ ಕರಾವಳಿ ಮುನ್ಸೂಚನೆ ಪರಿಶೀಲಿಸಿ." if role == "Marine & Coastal"
                        else (" ಜಲಾವೃತ ಪ್ರದೇಶಗಳಿಗಾಗಿ ನಗರ ಪಾಲಿಕೆ ಎಚ್ಚರಿಕೆಗಳನ್ನು ಗಮನಿಸಿ." if role == "Smart City"
                              else " ದೈನಂದಿನ ಪ್ರಯಾಣಕ್ಕೆ ಆರಾಮದಾಯಕ ಬಟ್ಟೆ ಮತ್ತು ಅಗತ್ಯವಿದ್ದರೆ ಛತ್ರಿ ಬಳಸಿ.")))
        )
        p4 = f"{role_note_kn.strip()}{tmrw_kn}"
        return "\n\n".join([p1, p2, p3, p4])

    if lang == "Hindi":
        p1 = f"{c_name} ({role}): अभी तापमान {temp}°C (महसूस {feels}°C) और मौसम {cond} है। नमी {hum}, वायुदाब {press}, दृश्यता {vis} तथा हवा की गति {wind} है।"
        range_hi = f"अगले 12 घंटों में तापमान {low_12}°C से {high_12}°C के बीच रहने की संभावना है" if (low_12 is not None and high_12 is not None) else "तापमान सामान्य बना रहेगा"
        rain_hi = f"बारिश की संभावना {peak_rain_time} के आसपास अधिकतम {max_rain}% तक पहुँच सकती है।" if max_rain >= 30 else f"भारी बारिश की संभावना कम है (अधिकतम {max_rain}%)।"
        p2 = f"{range_hi}; {rain_hi} सूर्योदय {sunrise} और सूर्यास्त {sunset}।"
        aqi_hi = f"वायु गुणवत्ता {aqi} AQI ({aqi_label})" if aqi is not None else "वायु गुणवत्ता डेटा उपलब्ध नहीं"
        uv_hi = f"UV इंडेक्स {uv} ({uv_label})" if uv is not None else "UV डेटा उपलब्ध नहीं"
        p3 = f"{aqi_hi}; {uv_hi}। {('बाहरी भारी गतिविधि सीमित रखें।' if (aqi is not None and aqi > 100) else 'वायु स्थिति फ़िलहाल सामान्य है।')}"
        tmrw_hi = f" कल ({tmrw.get('day')}): {tmrw.get('min_c')}°C–{tmrw.get('max_c')}°C।" if tmrw else ""
        role_note_hi = (
            " विमानन सूचना: यह केवल सूचनात्मक प्रोटोटाइप है; आधिकारिक METAR/TAF ब्रीफिंग का विकल्प नहीं है।"
            if role == "Aviation"
            else (" स्थानीय मिट्टी और फसल की स्थिति देखकर ही सिंचाई व खेत कार्य की योजना बनाएं।" if role == "Agriculture"
                  else (" समुद्र में जाने से पहले आधिकारिक तटीय पूर्वानुमान की पुष्टि करें।" if role == "Marine & Coastal"
                        else (" जलभराव वाले क्षेत्रों के लिए नगर निगम व आपातकालीन अलर्ट देखते रहें।" if role == "Smart City"
                              else " मौसम के अनुसार आरामदायक कपड़े पहनें और बारिश की संभावना होने पर छाता साथ रखें।")))
        )
        p4 = f"{role_note_hi.strip()}{tmrw_hi}"
        return "\n\n".join([p1, p2, p3, p4])

    # English — rich 4-paragraph regional weather briefing covering every aspect
    p1 = (
        f"Current conditions across {c_name} show {cond} skies at {temp}°C (feels like {feels}°C). "
        f"Atmosphere telemetry registers {hum} relative humidity, {press} surface pressure, "
        f"and {vis} horizontal visibility, with surface winds blowing at {wind}."
    )

    if low_12 is not None and high_12 is not None and low_12 != high_12:
        trend_phrase = f"temperatures move between {low_12}°C and {high_12}°C over the next 12 hours"
    else:
        trend_phrase = f"temperatures stay steady near {temp}°C over the next 12 hours"
    rain_phrase = (
        f"precipitation risk peaks at {max_rain}% around {peak_rain_time or 'the coming hours'}, so plan outdoor windows carefully"
        if max_rain >= 35
        else f"rain probability stays relatively contained (peaking at {max_rain}%{f' around {peak_rain_time}' if peak_rain_time and max_rain > 0 else ''})"
    )
    daylight_phrase = f" Daylight runs from {sunrise} sunrise to {sunset} sunset." if (sunrise != "--" and sunset != "--") else ""
    p2 = f"Through the rest of the day, {trend_phrase}, while {rain_phrase}.{daylight_phrase}"

    aqi_parts = []
    if aqi is not None:
        pm_note = f" (PM2.5 {pm25} µg/m³)" if pm25 is not None else ""
        if aqi <= 50:
            aqi_parts.append(f"Air quality is clean at {aqi} AQI ({aqi_label or 'Good'}){pm_note}, well suited for outdoor exposure.")
        elif aqi <= 100:
            aqi_parts.append(f"Air quality sits at {aqi} AQI ({aqi_label or 'Moderate'}){pm_note}; acceptable for most people, though unusually sensitive groups should pace prolonged exertion.")
        else:
            aqi_parts.append(f"Air quality is elevated at {aqi} AQI ({aqi_label or 'Sensitive'}){pm_note}; limit heavy outdoor exertion and consider indoor ventilation.")
    if uv is not None:
        if uv <= 2:
            aqi_parts.append(f"UV exposure is low ({uv}{f' {uv_label}' if uv_label else ''}), requiring minimal sun protection right now.")
        elif uv <= 5:
            aqi_parts.append(f"UV exposure is moderate ({uv}{f' {uv_label}' if uv_label else ''}); sunglasses and SPF 30+ are advised during midday peaks.")
        else:
            aqi_parts.append(f"UV exposure is elevated ({uv}{f' {uv_label}' if uv_label else ''}); prioritize shade, protective eyewear, and SPF 30+ reapplication.")
    if is_storm:
        aqi_parts.append("Active convective/thunderstorm conditions are present — monitor for lightning, sudden gusts, and rapid visibility drops.")
    p3 = " ".join(aqi_parts) if aqi_parts else "Air quality and UV sensors are currently reporting baseline telemetry with no severe atmospheric advisories."

    # Role-specific action plan + tomorrow / multi-day outlook
    if role == "Agriculture":
        soil_m = ((extra_data or {}).get("current") or {}).get("soil_moisture_0_to_1cm")
        soil_t = ((extra_data or {}).get("current") or {}).get("soil_temperature_0cm")
        et0_vals = [v for v in ((extra_data or {}).get("hourly") or {}).get("evapotranspiration") or [] if v is not None]
        soil_detail = (
            f" Surface soil moisture reads {soil_m:.2f} m³/m³" + (f" at {round(soil_t)}°C" if soil_t is not None else "") + "."
            if soil_m is not None
            else ""
        )
        et_detail = f" Evapotranspiration is near {et0_vals[0]:.2f} mm/hr." if et0_vals else ""
        if max_rain >= 50:
            action = f"Agriculture guidance: with up to {max_rain}% rain probability,{soil_detail}{et_detail} plan outdoor field operations, harvesting, and irrigation around expected rainfall and verify local crop and soil drainage conditions before spraying."
        else:
            action = f"Agriculture guidance: dry-to-mild conditions are generally favorable for routine outdoor field planning.{soil_detail}{et_detail} High humidity or breezy periods should still be weighed against local soil tests and crop stage before adjusting irrigation."
    elif role == "Marine & Coastal":
        m_curr = (extra_data or {}).get("current") or {}
        wave_h = m_curr.get("wave_height")
        wave_p = m_curr.get("wave_period")
        wave_detail = (
            f"Coastal wave telemetry shows {wave_h} m significant wave height" + (f" with a {wave_p}s period." if wave_p is not None else ".")
            if wave_h is not None
            else "Wave height data is unavailable for this inland coordinate; coastal wind and storm indicators are provided instead."
        )
        action = f"Marine & Coastal guidance: {wave_detail} Track surface winds ({wind}), visibility ({vis}), and {'elevated storm activity' if is_storm else f'{max_rain}% shower probability'} closely. Always verify official marine forecasts and harbor advisories prior to departure."
    elif role == "Aviation":
        av_curr = (extra_data or {}).get("current") or {}
        av_hourly = (extra_data or {}).get("hourly") or {}
        w80_vals = [v for v in (av_hourly.get("wind_speed_80m") or []) if v is not None]
        w120_vals = [v for v in (av_hourly.get("wind_speed_120m") or []) if v is not None]
        cloud = av_curr.get("cloud_cover")
        upper = (
            f" Model upper-level winds read {round(w80_vals[0])} km/h at 80m and {round(w120_vals[0])} km/h at 120m."
            if (w80_vals and w120_vals)
            else ""
        )
        cloud_str = f"cloud cover {cloud}%" if cloud is not None else "cloud cover unavailable"
        action = f"Aviation guidance: surface wind {wind}, visibility {vis}, {cloud_str}, and pressure reference {press}.{upper} {'Convective thunderstorm risk requires heightened caution.' if is_storm else f'Peak precipitation probability is {max_rain}%.'} Informational prototype only — always verify official METAR/TAF and pre-flight operational briefings."
    elif role == "Smart City":
        risk = "High" if (is_storm or max_rain >= 75) else "Moderate" if max_rain >= 45 else "Low"
        action = (
            f"Smart City guidance: overall weather-disruption and waterlogging risk is {risk} (peak rain chance {max_rain}%, wind {wind}, visibility {vis}). "
            + ("Prioritize drainage inspection, commuter alerts, and transit contingency monitoring for low-lying corridors." if risk == "High"
               else "Keep routine drainage checks and peak-hour traffic monitoring active in case localized showers build." if risk == "Moderate"
               else "Urban transport and drainage infrastructure face low weather-related disruption risk right now.")
            + " Confirm flood-prone locations strictly against official municipal GIS and emergency feeds."
        )
    else:
        comfort = (
            "Carry an umbrella and allow extra commute buffer." if max_rain >= 50
            else "Light, breathable layers suit warm daytime stretches; keep a light layer ready after sunset." if (temp is not None and temp >= 24)
            else "Layer up comfortably, especially during cooler morning and late-evening windows." if (temp is not None and temp <= 18)
            else "Comfortable everyday layers suit both commuting and outdoor errands."
        )
        action = f"General outlook & advice: {comfort}"

    outlook_parts = []
    if tmrw:
        tmrw_rain = f", {tmrw.get('rain')} rain chance" if tmrw.get("rain") else ""
        outlook_parts.append(f"Tomorrow ({tmrw.get('day')}) trends {tmrw.get('min_c')}°C–{tmrw.get('max_c')}°C ({(tmrw.get('condition') or 'mixed').lower()}{tmrw_rain}).")
    if wettest_day and (wettest_day.get("rain_prob") or 0) >= 40:
        outlook_parts.append(f"Wettest window in the 7-day outlook is {wettest_day.get('day')} at {wettest_day.get('rain_prob')}% rain probability.")
    p4 = " ".join([action] + outlook_parts)

    return "\n\n".join([p1, p2, p3, p4])


def _build_role_qa_fallback(role: str, query_text: str, ctx: dict, extra_data: Optional[dict], language: str = "English") -> str:
    """Intent-aware Q&A fallback so follow-up chatbox questions never repeat the full briefing."""
    q = (query_text or "").strip().lower()
    lang = LANGUAGE_MAP.get(language, "English")
    city = ctx.get("city") or "your city"
    temp = ctx.get("temperature")
    feels = ctx.get("apparent_temperature", temp)
    cond = (ctx.get("condition") or "mixed conditions").lower()
    hum = ctx.get("humidity") or "--"
    wind = ctx.get("wind") or "--"
    press = ctx.get("pressure") or "--"
    vis = ctx.get("visibility") or "--"
    uv = ctx.get("uv_index")
    uv_label = ctx.get("uv_label") or ""
    aqi = ctx.get("aqi")
    aqi_label = ctx.get("aqi_label") or ""
    sunrise = ctx.get("sunrise") or "--"
    sunset = ctx.get("sunset") or "--"
    hourly = (ctx.get("hourly") or [])[:12]
    temps = [h.get("temp_c") for h in hourly if h.get("temp_c") is not None]
    low_12 = min(temps) if temps else temp
    high_12 = max(temps) if temps else temp
    peak_rain_item = max(hourly, key=lambda h: (h.get("rain_prob") or 0), default={"rain_prob": 0, "time": ""})
    max_rain = int(peak_rain_item.get("rain_prob") or 0)
    peak_time = peak_rain_item.get("time") or ""
    forecast = ctx.get("forecast") or []
    tmrw = forecast[1] if len(forecast) > 1 else None
    is_storm = bool(re.search(r"thunder|storm|hail", cond))
    av_curr = (extra_data or {}).get("current") or {}
    av_hourly = (extra_data or {}).get("hourly") or {}
    soil_m = av_curr.get("soil_moisture_0_to_1cm")
    soil_t = av_curr.get("soil_temperature_0cm")
    wave_h = av_curr.get("wave_height")
    wave_p = av_curr.get("wave_period")
    wave_d = av_curr.get("wave_direction")

    # Greetings
    if re.fullmatch(r"(hi+|hello+|hey+|yo|hola|namaste|good\s+(morning|afternoon|evening))[!.?]*", q):
        if lang == "Kannada":
            return f"ನಮಸ್ಕಾರ! ನಾನು {city} ಗಾಗಿ WeatherGPT ({role}). ಮಳೆ, ಉಡುಪು, ಗಾಳಿ, AQI, UV ಅಥವಾ ನಾಳೆಯ ಹವಾಮಾನದ ಬಗ್ಗೆ ಕೇಳಿ."
        if lang == "Hindi":
            return f"नमस्ते! मैं {city} के लिए WeatherGPT ({role}) हूँ। बारिश, कपड़े, हवा, AQI, UV या कल के मौसम के बारे में पूछें।"
        return f"Hey! I'm WeatherGPT in {role} mode for {city} ({temp}°C, {cond}). Ask me anything specific — rain, outfits, commute, wind, visibility, AQI, UV, or tomorrow's outlook."

    # Non-English targeted answers
    if lang == "Kannada":
        if re.search(r"(umbrella|rain|shower|wet|storm|ಮಳೆ|ಛತ್ರಿ)", q):
            return (
                f"{city} ನಲ್ಲಿ ಮುಂದಿನ 12 ಗಂಟೆಗಳಲ್ಲಿ ಮಳೆ ಸಾಧ್ಯತೆ ಗರಿಷ್ಠ {max_rain}%"
                + (f" ({peak_time} ವೇಳೆಗೆ)" if peak_time and max_rain > 0 else "")
                + (". ಛತ್ರಿ ತೆಗೆದುಕೊಂಡು ಹೋಗಿ." if max_rain >= 40 else ". ಸದ್ಯಕ್ಕೆ ಛತ್ರಿ ಅಗತ್ಯವಿಲ್ಲ.")
            )
        if re.search(r"(wear|outfit|cloth|jacket|ಬಟ್ಟೆ|ಉಡುಪು)", q):
            return f"{city} ನಲ್ಲಿ {temp}°C (ಅನುಭವ {feels}°C), ತೇವಾಂಶ {hum}. ಹಗುರ ಮತ್ತು ಆರಾಮದಾಯಕ ಬಟ್ಟೆ ಧರಿಸಿ; ಸಂಜೆ {low_12}°C ಹತ್ತಿರ ತಂಪಾಗಬಹುದು."
        if re.search(r"(aqi|air|run|exercise|ಗಾಳಿ ಗುಣಮಟ್ಟ)", q):
            return f"{city} ಗಾಳಿಯ ಗುಣಮಟ್ಟ {aqi} AQI ({aqi_label}). " + ("ಹೊರಗೆ ಹೆಚ್ಚು ಶ್ರಮದ ವ್ಯಾಯಾಮ ತಪ್ಪಿಸಿ." if (aqi is not None and aqi > 100) else "ಹೊರಗಿನ ಚಟುವಟಿಕೆಗೆ ಸೂಕ್ತವಾಗಿದೆ.")
        return f"{city} ({role}): ಸದ್ಯ {temp}°C, {cond}, ಮಳೆ ಸಾಧ್ಯತೆ {max_rain}%, ಗಾಳಿ {wind}, AQI {aqi}."

    if lang == "Hindi":
        if re.search(r"(umbrella|rain|shower|wet|storm|बारिश|छाता)", q):
            return (
                f"{city} में अगले 12 घंटों में बारिश की संभावना अधिकतम {max_rain}%"
                + (f" ({peak_time} के आसपास)" if peak_time and max_rain > 0 else "")
                + (" है — छाता साथ रखें।" if max_rain >= 40 else " है — फ़िलहाल छाते की ज़रूरत नहीं।")
            )
        if re.search(r"(wear|outfit|cloth|jacket|कपड़े)", q):
            return f"{city} में तापमान {temp}°C (महसूस {feels}°C) और नमी {hum} है। हल्के आरामदायक कपड़े पहनें; बाद में तापमान {low_12}°C–{high_12}°C रहेगा।"
        if re.search(r"(aqi|air|run|exercise|हवा की गुणवत्ता)", q):
            return f"{city} में वायु गुणवत्ता {aqi} AQI ({aqi_label}) है। " + ("बाहरी भारी गतिविधि सीमित रखें।" if (aqi is not None and aqi > 100) else "बाहरी गतिविधि के लिए ठीक है।")
        return f"{city} ({role}): अभी {temp}°C, {cond}, बारिश की संभावना {max_rain}%, हवा {wind}, AQI {aqi}।"

    # Aviation altitude winds / cloud cover / METAR
    if re.search(r"\b(80m|120m|upper|altitude|shear|cloud|ceiling|metar|taf|fly|flight|runway)\b", q):
        w80_vals = [v for v in (av_hourly.get("wind_speed_80m") or []) if v is not None]
        w120_vals = [v for v in (av_hourly.get("wind_speed_120m") or []) if v is not None]
        cloud = av_curr.get("cloud_cover")
        parts = [f"In {city}, surface wind is {wind} with {vis} visibility and {press} pressure."]
        if w80_vals or w120_vals:
            parts.append(
                f"Upper model winds read {round(w80_vals[0]) if w80_vals else '--'} km/h at 80m and "
                f"{round(w120_vals[0]) if w120_vals else '--'} km/h at 120m."
            )
        if cloud is not None:
            parts.append(f"Cloud cover is {cloud}% ({cond}).")
        if role == "Aviation":
            parts.append("Informational prototype only — verify official METAR/TAF and pre-flight briefings before operating.")
        return " ".join(parts)

    # Marine wave / boat / coast
    if re.search(r"\b(wave|swell|boat|sail|fish|sea|ocean|coast|harbor|marine|shore|tide)\b", q):
        if wave_h is not None:
            wave_txt = f"Coastal wave height near {city} is {wave_h} m" + (f" with a {wave_p}s period" if wave_p is not None else "") + (f" (bearing {round(wave_d)}°)." if wave_d is not None else ".")
        else:
            wave_txt = f"Wave height telemetry is unavailable for {city} (inland coordinate)."
        storm_txt = " Thunderstorm hazard is active — avoid open water." if is_storm else f" Rain chance peaks at {max_rain}% with {vis} visibility and {wind} winds."
        return f"{wave_txt}{storm_txt} Always confirm official marine forecasts and harbor advisories before departing."

    # Agriculture soil / irrigation / crop / field / spray
    if re.search(r"\b(soil|irrigat\w*|crop\w*|farm\w*|field\w*|spray\w*|harvest\w*|plant\w*|agri\w*|moisture|evapotrans\w*)\b", q):
        parts = []
        if re.search(r"\b(irrigat\w*|water\w*)\b", q):
            parts.append(
                f"Peak rain chance in {city} is {max_rain}% over the next 12 hours"
                + (" — consider holding irrigation until rainfall totals are verified." if max_rain >= 50 else " — dry outlook, so base irrigation on actual soil moisture and crop stage.")
            )
        else:
            parts.append(
                f"For field operations in {city}: {temp}°C, {hum} humidity, {wind} winds, and {max_rain}% peak rain chance."
            )
        if soil_m is not None:
            parts.append(f"Surface soil moisture is {soil_m:.2f} m³/m³" + (f" at {round(soil_t)}°C." if soil_t is not None else "."))
        et_vals = [v for v in (av_hourly.get("evapotranspiration") or []) if v is not None]
        if et_vals:
            parts.append(f"Hourly evapotranspiration is near {et_vals[0]:.2f} mm/hr.")
        parts.append("Confirm with local soil tests and agronomic guidance before spraying or altering irrigation.")
        return " ".join(parts)

    # Smart City waterlogging / flood / drain / traffic / alerts
    if re.search(r"\b(waterlog\w*|flood\w*|drain\w*|traffic|road\w*|urban|infra\w*|disrupt\w*|municipal|alert\w*|warning\w*)\b", q):
        risk = "High" if (is_storm or max_rain >= 75) else "Moderate" if max_rain >= 45 else "Low"
        return (
            f"Urban waterlogging & disruption risk in {city} is {risk} over the next 12 hours "
            f"(peak rain probability {max_rain}%, wind {wind}, visibility {vis}). "
            + ("Closely monitor drainage corridors and commuter advisories." if risk != "Low" else "Normal traffic and drainage conditions are expected.")
            + " Verify flood-prone streets strictly against official municipal GIS feeds."
        )

    # Umbrella / rain / storm
    if re.search(r"\b(umbrella|rain|shower|drizzle|wet|storm|precip|thunder)\b", q):
        if is_storm or max_rain >= 65:
            return f"Yes — bring an umbrella in {city}. Rain/storm risk peaks at {max_rain}% around {peak_time or 'the next 12 hours'} (currently {cond})."
        if max_rain >= 35:
            return f"Good idea to pack a compact umbrella in {city} — rain probability peaks around {max_rain}% near {peak_time or 'the coming hours'}."
        return f"No umbrella needed right now in {city} — rain chance stays low (peaking at {max_rain}% over the next 12 hours, currently {cond})."

    # Outfit / clothing
    if re.search(r"\b(wear|outfit|cloth|jacket|coat|dress|shirt|sweater|hoodie|evening|cold|hot)\b", q):
        if temp is None:
            return f"Dress in comfortable layers for {city} based on current conditions."
        if temp >= 30 or (feels is not None and feels >= 30):
            advice = "Go with light, breathable cotton or linen — humidity makes it feel warmer than the thermometer."
        elif temp >= 23:
            advice = "Light, breathable everyday clothes work best for daytime; keep a thin layer handy if it drops later."
        elif temp >= 16:
            advice = "Wear comfortable layers — a light shirt with a thin jacket or overshirt suits the breeze."
        elif temp >= 8:
            advice = "A sweater or medium jacket over a base layer will keep you warm."
        else:
            advice = "Bundle up with a warm coat, knitwear, and gloves or a scarf."
        range_note = f" Next 12h ranges {low_12}°C–{high_12}°C with {wind} winds and {hum} humidity." if (low_12 is not None and high_12 is not None) else ""
        return f"In {city}, it's {temp}°C (feels like {feels}°C, {cond}). {advice}{range_note}"

    # Commute / travel / drive
    if re.search(r"\b(commut\w*|travel\w*|drive|driving|ride|riding|bike|scooter|walk\w*|trip\w*|go out|outside)\b", q):
        if is_storm or max_rain >= 65:
            note = f"Allow extra travel time and watch for wet roads — rain peaks at {max_rain}% near {peak_time}."
        elif aqi is not None and aqi > 100:
            note = f"Road conditions are dry (rain {max_rain}%, visibility {vis}), though AQI is elevated at {aqi} ({aqi_label}) — keep windows closed or wear a mask on open rides."
        else:
            note = f"Good conditions for commuting right now — {cond}, {vis} visibility, {wind} winds, and {max_rain}% peak rain chance."
        return f"Commute outlook for {city} ({temp}°C): {note}"

    # Air quality / running / workout
    if re.search(r"\b(aqi|air|pollut\w*|pm2|pm10|mask\w*|run|running|jog\w*|exercise|workout\w*|breath\w*)\b", q):
        if aqi is None:
            return f"Air quality data is currently unavailable for {city}."
        pm = f" (PM2.5 {ctx.get('pm2_5')} µg/m³)" if ctx.get("pm2_5") is not None else ""
        if aqi <= 50:
            return f"Air quality in {city} is {aqi} AQI ({aqi_label or 'Good'}){pm} — great for running or outdoor workouts."
        if aqi <= 100:
            return f"Air quality in {city} is {aqi} AQI ({aqi_label or 'Moderate'}){pm} — fine for most people; sensitive individuals should pace prolonged exercise."
        return f"Air quality in {city} is elevated at {aqi} AQI ({aqi_label or 'Sensitive'}){pm}. Limit intense outdoor workouts and consider indoor training or a mask."

    # UV / sunscreen
    if re.search(r"\b(uv|sun|sunscreen|spf|burn|tan)\b", q):
        if uv is None:
            return f"UV index data is currently unavailable for {city}."
        return (
            f"UV index in {city} is {uv} ({uv_label or 'Low'}). "
            + ("Minimal protection is needed right now." if uv <= 2 else "Wear SPF 30+ sunscreen and sunglasses around midday." if uv <= 5 else "Use SPF 30+, shade, and protective eyewear.")
        )

    # Wind / visibility / pressure
    if re.search(r"\b(wind\w*|breeze|gust\w*|visib\w*|fog\w*|haze|hazy|pressur\w*|baromet\w*)\b", q):
        return f"In {city}, wind is {wind}, horizontal visibility is {vis}, and surface pressure is {press} ({cond})."

    # Sunrise / sunset / daylight
    if re.search(r"\b(sunrise|sunset|daylight|dark|dawn|dusk)\b", q):
        return f"Today in {city}, sunrise is at {sunrise} and sunset is at {sunset}."

    # Tomorrow / 7-day forecast
    if re.search(r"\b(tomorrow|next\s+day|week|7-day|forecast|weekend)\b", q):
        if tmrw:
            t_rain = f" with {tmrw.get('rain')} rain chance" if tmrw.get("rain") else ""
            return f"Tomorrow ({tmrw.get('day')}) in {city}: {(tmrw.get('condition') or 'mixed').lower()}, {tmrw.get('min_c')}°C to {tmrw.get('max_c')}°C{t_rain}."
        return f"Multi-day forecast details aren't available right now for {city}."

    # Generic fallback referencing their exact question (never repeating the 4-paragraph briefing verbatim)
    return (
        f"Based on live {city} telemetry ({temp}°C, feels like {feels}°C, {cond}, {hum} humidity, {wind} wind, "
        f"{max_rain}% peak rain chance, {aqi if aqi is not None else '--'} AQI), I'm currently answering in offline telemetry mode. "
        f"Try asking specifically about rain/umbrella, outfits, commute, wind/visibility, AQI, UV, soil/waves, or tomorrow's forecast."
    )


@app.post("/chat-role")
async def chat_role(request: ChatRequest):
    raw_query = (request.message or request.query or "").strip()
    role = _normalize_role(request.role)
    is_followup = bool(request.is_followup)
    query_text = raw_query
    if not query_text:
        is_followup = False
        query_text = (
            f"Provide a comprehensive, multi-aspect {role} regional weather briefing covering "
            "current atmosphere, remaining-day trajectory, wind, AQI, UV, daylight, tomorrow/7-day outlook, and operational precautions."
        )

    w_ctx = request.weather_context if isinstance(request.weather_context, dict) else None
    city = request.city or (w_ctx.get("city") if w_ctx else None)
    if not city:
        try:
            intent = await asyncio.to_thread(extract_intent, query_text)
            city = intent.get("city")
        except RuntimeError:
            return {"error": "The AI service is temporarily unavailable. Please try again in a moment."}

    if not city:
        return {
            "error": "I couldn't figure out which city you're asking about. Try including a city name, e.g. 'weather in Chennai'."
        }

    # If the frontend supplied canonical weather telemetry with lat/lon, reuse it so UI tiles & briefing ALWAYS match 100%
    if w_ctx and w_ctx.get("lat") is not None and w_ctx.get("lon") is not None and w_ctx.get("temperature") is not None:
        location = {
            "name": w_ctx.get("city") or city,
            "country": w_ctx.get("country") or "",
            "lat": w_ctx["lat"],
            "lon": w_ctx["lon"],
        }
        weather_data = w_ctx
        aqi_current = {
            "us_aqi": w_ctx.get("aqi"),
            "uv_index": w_ctx.get("uv_index"),
            "pm2_5": w_ctx.get("pm2_5"),
            "pm10": w_ctx.get("pm10"),
        }
    else:
        try:
            location = await get_coordinates(city)
        except ValueError:
            return {"error": f"Sorry, I couldn't find the city '{city}'. Please check the spelling and try again."}
        except Exception:
            return {"error": "Couldn't reach the location service. Please check your internet connection and try again."}

        try:
            weather_data, aqi_data = await asyncio.gather(
                get_weather(location["lat"], location["lon"], city_name=city),
                get_aqi(location["lat"], location["lon"]),
            )
        except Exception:
            return {"error": "Couldn't fetch weather data right now. Please try again shortly."}
        aqi_current = aqi_data.get("current", {}) if isinstance(aqi_data, dict) else {}

    canonical_ctx = _normalize_canonical_context(location["name"], w_ctx, weather_data, aqi_current)

    extra_data = None
    try:
        if role == "Aviation":
            extra_data = await get_aviation_data(location["lat"], location["lon"])
        elif role == "Marine & Coastal":
            extra_data = await get_marine_data(location["lat"], location["lon"])
        elif role == "Agriculture":
            extra_data = await get_agriculture_data(location["lat"], location["lon"])
    except Exception:
        extra_data = None

    source = "groq"
    try:
        reply = await asyncio.to_thread(
            explain_weather,
            query_text,
            canonical_ctx,
            role,
            extra_data,
            LANGUAGE_MAP.get(request.language, "English"),
            aqi_current,
            is_followup,
        )
    except Exception as e:
        print(f"[ChatRole] Falling back for role '{role}' (followup={is_followup}): {e}")
        source = "fallback"
        if is_followup:
            reply = _build_role_qa_fallback(role, query_text, canonical_ctx, extra_data, request.language)
        else:
            reply = _build_role_fallback(role, location["name"], weather_data, extra_data, request.language, canonical_ctx=canonical_ctx)

    try:
        alerts = generate_alerts(weather_data, role, aqi_data=aqi_current)
    except Exception:
        alerts = []

    return {
        "reply": reply,
        "location": location,
        "raw_weather": weather_data,
        "aqi": aqi_current,
        "extra_data": extra_data,
        "role": role,
        "alerts": alerts,
        "disclaimer": ROLE_DISCLAIMERS.get(role),
        "source": source,
    }
