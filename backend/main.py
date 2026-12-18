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


def _build_role_fallback(role: str, city: str, weather_data: dict, extra_data: dict, language: str = "English") -> str:
    curr = (weather_data or {}).get("current") or {}
    hourly = (weather_data or {}).get("hourly") or {}
    temp = curr.get("temperature_2m")
    hum = curr.get("relative_humidity_2m")
    wind = curr.get("wind_speed_10m")
    probs = [p for p in (hourly.get("precipitation_probability") or [])[:12] if p is not None]
    max_rain = max(probs) if probs else 0

    if language in ("Kannada", "Hindi", "ಕನ್ನಡ", "हिंदी"):
        return _build_remaining_day_briefing(
            {
                "city": city,
                "temperature": temp,
                "apparent_temperature": temp,
                "condition": "Mixed conditions",
                "humidity": f"{hum}%" if hum is not None else "--",
                "wind": f"{wind} km/h" if wind is not None else "--",
                "hourly": [{"temp_c": temp, "rain_prob": max_rain}],
            },
            language,
        )

    if role == "Agriculture":
        soil_m = ((extra_data or {}).get("current") or {}).get("soil_moisture_0_to_1cm")
        soil_note = f" Surface soil moisture reads around {soil_m} m³/m³." if soil_m is not None else ""
        if max_rain >= 50:
            return (
                f"Rain is likely in {city} over the next 12 hours (peak {max_rain}%) with {temp}°C, "
                f"{hum}% humidity, and {wind} km/h winds.{soil_note} Depending on crop and soil conditions, "
                "outdoor field operations and irrigation may need to be planned around the rainfall."
            )
        return (
            f"Conditions in {city} look generally calm for outdoor farm planning ({temp}°C, {hum}% humidity, "
            f"{wind} km/h winds, rain chance up to {max_rain}%).{soil_note} Monitor local soil moisture before adjusting irrigation."
        )

    if role == "Marine & Coastal":
        m_curr = (extra_data or {}).get("current") or {}
        wave_h = m_curr.get("wave_height")
        wave_note = (
            f" Coastal wave height is near {wave_h} m."
            if wave_h is not None
            else " Wave height data is unavailable for this location."
        )
        return (
            f"Marine & coastal outlook for {city}: winds at {wind} km/h and peak rain/shower chance {max_rain}% "
            f"over the next 12 hours.{wave_note} Confirm official coastal advisories before boating or fishing."
        )

    if role == "Aviation":
        av_curr = (extra_data or {}).get("current") or {}
        vis_m = av_curr.get("visibility")
        vis_km = f"{round(vis_m / 1000, 1)} km" if vis_m is not None else "unavailable"
        cloud = av_curr.get("cloud_cover", curr.get("cloud_cover", "--"))
        return (
            f"Aviation overview for {city}: surface wind {wind} km/h, visibility {vis_km}, cloud cover {cloud}%, "
            f"and peak precipitation chance {max_rain}% over the next 12 hours. "
            "Informational prototype only — verify official METAR/TAF and pre-flight briefings before flying."
        )

    if role == "Smart City":
        risk = "elevated" if max_rain >= 70 else "moderate" if max_rain >= 40 else "low"
        return (
            f"Smart City status for {city}: urban rainfall/waterlogging risk is {risk} over the next 12 hours "
            f"(peak precipitation chance {max_rain}%, wind {wind} km/h, temp {temp}°C). "
            "Monitor official municipal drainage and traffic feeds if heavy showers develop."
        )

    if max_rain >= 50:
        return f"Rain is likely in {city} (peak {max_rain}% in the next 12 hours) at {temp}°C with {wind} km/h winds. Carry an umbrella if travelling."
    return f"In {city}, expect {temp}°C with {wind} km/h winds and a {max_rain}% peak rain chance over the next 12 hours. Dress comfortably for your plans."


@app.post("/chat-role")
async def chat_role(request: ChatRequest):
    query_text = (request.message or request.query or "").strip()
    role = _normalize_role(request.role)
    if not query_text:
        query_text = f"Provide a clear, practical {role} weather advisory based on current and upcoming conditions."

    city = request.city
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
            weather_data,
            role,
            extra_data,
            LANGUAGE_MAP.get(request.language, "English"),
            aqi_current,
        )
    except Exception as e:
        print(f"[ChatRole] Falling back for role '{role}': {e}")
        source = "fallback"
        reply = _build_role_fallback(role, location["name"], weather_data, extra_data, request.language)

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
