import asyncio
import os
from typing import Optional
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
from llm_service import extract_intent, explain_weather, get_groq_client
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


class ChatRequest(BaseModel):
    message: str = ""
    query: str = ""
    city: Optional[str] = None
    weather_context: Optional[dict] = None
    role: str = "General"
    language: str = "English"


def _build_local_advice(ctx: dict) -> str:
    city = (ctx or {}).get("city") or "your area"
    cond = (ctx or {}).get("condition") or "mixed conditions"
    temp = (ctx or {}).get("temperature")
    wind = (ctx or {}).get("wind")
    aqi = (ctx or {}).get("aqi")
    uv = (ctx or {}).get("uv_index")

    parts = []
    if temp is not None:
        parts.append(f"In {city}, it is currently {cond.lower()} at {temp}°C.")
        if temp >= 33:
            parts.append("Dress in light, breathable fabrics and stay hydrated.")
        elif temp <= 12:
            parts.append("Wear warm layers or a jacket before heading out.")
        else:
            parts.append("Light, comfortable layers are a good fit for today.")
    else:
        parts.append(f"Conditions in {city} are currently {cond.lower()}.")

    if wind:
        parts.append(f"Winds are around {wind}.")
    if uv is not None and uv >= 6:
        parts.append(f"UV is elevated at {uv}, so apply SPF 30+ sunscreen.")
    if aqi is not None and aqi > 100:
        parts.append(f"Air quality is {aqi} AQI — limit strenuous outdoor activity.")
    elif any(k in cond.lower() for k in ("rain", "drizzle", "shower", "storm")):
        parts.append("Carry an umbrella or waterproof jacket.")

    return " ".join(parts)


@app.get("/")
def read_root():
    return {
        "message": "WeatherGPT backend is running",
        "groq_configured": bool(os.getenv("GROQ_API_KEY", "").strip()),
    }


@app.post("/chat")
@app.post("/ask")
async def chat_with_weathergpt(req: ChatRequest):
    system_prompt = (
        "You are WeatherGPT, an intelligent, helpful, and concise weather AI assistant. "
        "Use the provided weather telemetry context (if available) to answer user questions, "
        "offer outfit advice, travel warnings, and explain meteorological conditions naturally in 2-3 sentences."
    )

    ctx = req.weather_context or {}

    # Allow /ask callers to pass just { query, city } without pre-fetched context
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
        context_str = (
            f"\nCurrent Weather Context: City: {ctx.get('city')}, "
            f"Temp: {ctx.get('temperature')}°C (Feels like: {ctx.get('apparent_temperature')}°C), "
            f"Condition: {ctx.get('condition')}, Humidity: {ctx.get('humidity')}, "
            f"Wind: {ctx.get('wind')}, UV: {ctx.get('uv_index')} ({ctx.get('uv_label')}), "
            f"AQI: {ctx.get('aqi')} ({ctx.get('aqi_label')}), "
            f"Sunrise: {ctx.get('sunrise')}, Sunset: {ctx.get('sunset')}."
        )

    msg = (req.message or req.query or "").strip()
    if not msg:
        msg = "What is the current weather advice?"

    client = get_groq_client()
    if client is None:
        fallback = _build_local_advice(ctx)
        return {"response": fallback, "reply": fallback, "answer": fallback}

    try:
        def _call_groq():
            return client.chat.completions.create(
                model="llama-3.3-70b-versatile",
                messages=[
                    {"role": "system", "content": system_prompt + context_str},
                    {"role": "user", "content": msg},
                ],
                max_tokens=250,
                temperature=0.7,
            )

        completion = await asyncio.to_thread(_call_groq)
        content = (completion.choices[0].message.content or "").strip() or _build_local_advice(ctx)
        return {"response": content, "reply": content, "answer": content}
    except Exception:
        fallback = _build_local_advice(ctx)
        return {"response": fallback, "reply": fallback, "answer": fallback}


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


@app.post("/chat-role")
async def chat_role(request: ChatRequest):
    query_text = (request.message or request.query or "").strip()
    if not query_text:
        return {"error": "Please type a question about the weather."}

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
        if request.role == "Aviation":
            extra_data = await get_aviation_data(location["lat"], location["lon"])
        elif request.role == "Marine":
            extra_data = await get_marine_data(location["lat"], location["lon"])
        elif request.role == "Agriculture":
            extra_data = await get_agriculture_data(location["lat"], location["lon"])
    except Exception:
        extra_data = None

    try:
        reply = await asyncio.to_thread(
            explain_weather,
            query_text,
            weather_data,
            request.role,
            extra_data,
            request.language,
            aqi_current,
        )
    except Exception:
        reply = "I have the weather data but couldn't generate an explanation right now. Please try again."

    try:
        alerts = generate_alerts(weather_data, request.role, aqi_data=aqi_current)
    except Exception:
        alerts = []

    return {
        "reply": reply,
        "location": location,
        "raw_weather": weather_data,
        "aqi": aqi_current,
        "role": request.role,
        "alerts": alerts,
    }
