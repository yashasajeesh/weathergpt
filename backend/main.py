import asyncio
import os
import httpx
from fastapi import FastAPI, APIRouter, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from groq import Groq
from weather_service import (
    get_coordinates,
    get_weather,
    get_aqi,
    get_complete_weather_data,
    fetch_weather_and_metrics,
    format_weather_payload,
    weather_code_to_desc,
    get_aviation_data,
    get_marine_data,
    get_agriculture_data,
    get_historical_weather,
)
from llm_service import extract_intent, explain_weather
from alerts_service import generate_alerts

groq_client = Groq(api_key=os.getenv("GROQ_API_KEY", ""))

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

router = APIRouter()

@router.get("/api/weather-complete")
@router.get("/weather-complete")
async def get_complete_weather(lat: float = 12.9716, lon: float = 77.5946, city: str = None):
    city_name = "Bengaluru"
    country_name = "India"
    if city:
        try:
            geo = await get_coordinates(city)
            lat = geo["lat"]
            lon = geo["lon"]
            city_name = geo["name"]
            country_name = geo.get("country", "")
        except Exception:
            raise HTTPException(status_code=404, detail=f"City '{city}' not found")
    elif not (abs(lat - 12.9716) < 0.001 and abs(lon - 77.5946) < 0.001):
        city_name = f"Lat: {round(lat, 2)}"
        country_name = f"Lon: {round(lon, 2)}"

    try:
        data = await fetch_weather_and_metrics(lat, lon, city_name, country_name)
        return data
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch weather metrics: {str(e)}")

app.include_router(router)

class ChatRequest(BaseModel):
    message: str = ""
    query: str = ""
    weather_context: dict = None
    role: str = "General"
    language: str = "English"

class AskRequest(BaseModel):
    query: str = ""
    message: str = ""
    city: str = None
    role: str = "General"
    language: str = "English"

@app.get("/")
def read_root():
    return {"message": "WeatherGPT backend is running"}

@app.post("/chat")
@app.post("/ask")
async def chat_with_weathergpt(req: ChatRequest):
    system_prompt = (
        "You are WeatherGPT, an intelligent, helpful, and concise weather AI assistant. "
        "Use the provided weather telemetry context (if available) to answer user questions, "
        "offer outfit advice, travel warnings, and explain meteorological conditions naturally in 2-3 sentences."
    )
    
    ctx = req.weather_context or {}
    context_str = ""
    if ctx:
        context_str = f"\nCurrent Weather Context: City: {ctx.get('city')}, Temp: {ctx.get('temperature')}°C, Condition: {ctx.get('condition')}, Humidity: {ctx.get('humidity')}, Wind: {ctx.get('wind')}, UV: {ctx.get('uv_index')}, AQI: {ctx.get('aqi')}."
    
    msg = req.message or req.query
    if not msg or not msg.strip():
        msg = "What is the current weather advice?"

    try:
        completion = groq_client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[
                {"role": "system", "content": system_prompt + context_str},
                {"role": "user", "content": msg}
            ],
            max_tokens=250,
            temperature=0.7
        )
        content = completion.choices[0].message.content
        return {
            "response": content,
            "reply": content,
            "answer": content
        }
    except Exception as e:
        fallback_city = ctx.get('city', 'the current location') if ctx else 'the current location'
        fallback_cond = ctx.get('condition', 'cloudy') if ctx else 'cloudy'
        fallback_temp = ctx.get('temperature', 20) if ctx else 20
        fallback = f"Based on {fallback_city}, it's {fallback_cond} at {fallback_temp}°C. Carry an umbrella if rain probability is elevated and dress comfortably!"
        return {
            "response": fallback,
            "reply": fallback,
            "answer": fallback
        }

@app.get("/weather")
async def get_weather_by_city(city: str = Query(...)):
    if not city.strip():
        raise HTTPException(status_code=400, detail="City name is required")
    try:
        coords = await get_coordinates(city)
        return await fetch_weather_and_metrics(coords["lat"], coords["lon"], coords["name"], coords["country"])
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/history")
async def history(city: str, days: int = 30):
    try:
        location = await get_coordinates(city)
    except Exception:
        location = None
    if location is None:
        return {"error": "City not found"}
    try:
        data = await get_historical_weather(location["lat"], location["lon"], days)
    except Exception:
        return {"error": "Couldn't fetch historical data right now. Please try again shortly."}
    return {"location": location, "history": data}

@app.post("/chat-role")
async def chat_role(request: ChatRequest):
    if not request.message or not request.message.strip():
        return {"error": "Please type a question about the weather."}

    try:
        intent = extract_intent(request.message)
    except RuntimeError:
        return {"error": "The AI service is temporarily unavailable. Please try again in a moment."}

    city = intent.get("city")
    if not city:
        return {"error": "I couldn't figure out which city you're asking about. Try including a city name, e.g. 'weather in Chennai'."}

    try:
        location = await get_coordinates(city)
    except Exception:
        return {"error": "Couldn't reach the location service. Please check your internet connection and try again."}

    if location is None:
        return {"error": f"Sorry, I couldn't find the city '{city}'. Please check the spelling and try again."}

    try:
        weather_data, aqi_data = await asyncio.gather(
            get_weather(location["lat"], location["lon"], city_name=city),
            get_aqi(location["lat"], location["lon"])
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
        reply = explain_weather(
            request.message,
            weather_data,
            request.role,
            extra_data=extra_data,
            language=request.language,
            aqi_data=aqi_current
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
        "alerts": alerts
    }
