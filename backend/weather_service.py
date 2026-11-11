# backend/weather_service.py
import httpx
import asyncio
import os
from datetime import datetime, timedelta, timezone
from cache import get_cached, set_cached

GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"
WEATHER_URL = "https://api.open-meteo.com/v1/forecast"
AIR_QUALITY_URL = "https://air-quality-api.open-meteo.com/v1/air-quality"
HISTORICAL_URL = "https://archive-api.open-meteo.com/v1/archive"

async def get_coordinates(city: str):
    cache_key = f"geo:{city.lower().strip()}"
    cached = get_cached(cache_key)
    if cached is not None:
        return cached

    async with httpx.AsyncClient(timeout=10.0) as client:
        res = await client.get(GEOCODING_URL, params={"name": city.strip(), "count": 1, "language": "en", "format": "json"})
        data = res.json()
        if not data.get("results"):
            raise ValueError(f"City '{city}' not found")
        result = data["results"][0]
        location = {
            "name": result.get("name"),
            "country": result.get("country", ""),
            "admin1": result.get("admin1", ""),
            "lat": result.get("latitude"),
            "lon": result.get("longitude")
        }
        set_cached(cache_key, location)
        return location

async def fetch_weather_and_metrics(lat: float, lon: float, city_name: str, country: str):
    cache_key = f"metrics:{round(lat, 2)}:{round(lon, 2)}"
    cached = get_cached(cache_key)
    if cached is not None:
        return cached

    async with httpx.AsyncClient(timeout=12.0) as client:
        # 1. Fetch Current + Hourly + 7-Day + Sun/Moon timing
        weather_params = {
            "latitude": lat,
            "longitude": lon,
            "current": "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m,uv_index",
            "hourly": "temperature_2m,precipitation_probability,weather_code",
            "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,uv_index_max",
            "timezone": "auto",
            "forecast_days": 7
        }

        # 2. Fetch Real-time AQI and UV
        aqi_params = {
            "latitude": lat,
            "longitude": lon,
            "current": "us_aqi,uv_index,pm2_5,pm10",
            "timezone": "auto"
        }

        # 3. Fetch Last 30 Days (Insights)
        today = datetime.now(timezone.utc).date()
        past_30 = today - timedelta(days=30)
        hist_params = {
            "latitude": lat,
            "longitude": lon,
            "start_date": past_30.strftime("%Y-%m-%d"),
            "end_date": (today - timedelta(days=1)).strftime("%Y-%m-%d"),
            "daily": "temperature_2m_max,temperature_2m_min,precipitation_sum",
            "timezone": "auto"
        }

        try:
            w_res, aqi_res, hist_res = await asyncio.gather(
                client.get(WEATHER_URL, params=weather_params),
                client.get(AIR_QUALITY_URL, params=aqi_params),
                client.get(HISTORICAL_URL, params=hist_params)
            )
            w_data = w_res.json() if w_res.status_code == 200 else {}
            aqi_data = aqi_res.json() if aqi_res.status_code == 200 else {}
            hist_data = hist_res.json() if hist_res.status_code == 200 else {}
        except Exception:
            # Fallback if historical fails or connection error
            w_res = await client.get(WEATHER_URL, params=weather_params)
            aqi_res = await client.get(AIR_QUALITY_URL, params=aqi_params)
            w_data = w_res.json()
            aqi_data = aqi_res.json()
            hist_data = {}

    payload = format_weather_payload(w_data, aqi_data, hist_data, city_name, country, lat, lon)
    set_cached(cache_key, payload)
    return payload

def weather_code_to_desc(code):
    mapping = {
        0: ("Clear Sky", "☀️"), 1: ("Mainly Clear", "🌤️"), 2: ("Partly Cloudy", "⛅"),
        3: ("Overcast", "☁️"), 45: ("Fog", "🌫️"), 51: ("Light Drizzle", "🌦️"),
        61: ("Slight Rain", "🌧️"), 63: ("Moderate Rain", "🌧️"), 65: ("Heavy Rain", "🌧️"),
        80: ("Rain Showers", "🌦️"), 95: ("Thunderstorm", "⛈️")
    }
    return mapping.get(code, ("Cloudy", "⛅"))

def format_weather_payload(w, aqi, hist, city, country, lat, lon):
    curr = w.get("current", {})
    daily = w.get("daily", {})
    hourly = w.get("hourly", {})
    aqi_curr = aqi.get("current", {})

    condition_text, icon = weather_code_to_desc(curr.get("weather_code", 0))

    # Format Hourly (first 12 entries)
    hourly_items = []
    times = hourly.get("time", [])[:12]
    temps = hourly.get("temperature_2m", [])[:12]
    rains = hourly.get("precipitation_probability", [])[:12]
    codes = hourly.get("weather_code", [])[:12]

    for i in range(len(times)):
        try:
            t_label = "Now" if i == 0 else datetime.fromisoformat(times[i]).strftime("%I %p").lstrip("0")
        except Exception:
            t_label = f"+{i}h"
        _, h_icon = weather_code_to_desc(codes[i] if i < len(codes) else 0)
        rain_val = rains[i] if i < len(rains) else None
        hourly_items.append({
            "time": t_label,
            "temp": f"{round(temps[i])}°" if (i < len(temps) and temps[i] is not None) else "--",
            "icon": h_icon,
            "rain": f"{rain_val}%" if (rain_val is not None and rain_val > 10) else None
        })

    # Format 7 Days
    seven_days = []
    d_times = daily.get("time", [])
    d_max = daily.get("temperature_2m_max", [])
    d_min = daily.get("temperature_2m_min", [])
    d_codes = daily.get("weather_code", [])
    d_rain = daily.get("precipitation_probability_max", [])

    for i in range(len(d_times)):
        try:
            d_obj = datetime.fromisoformat(d_times[i])
            day_name = d_obj.strftime("%a")
        except Exception:
            day_name = f"Day {i+1}"
        _, d_icon = weather_code_to_desc(d_codes[i] if i < len(d_codes) else 0)
        max_str = f"{round(d_max[i])}°" if (i < len(d_max) and d_max[i] is not None) else "--"
        min_str = f"{round(d_min[i])}°" if (i < len(d_min) and d_min[i] is not None) else "--"
        rain_p = d_rain[i] if i < len(d_rain) else None
        seven_days.append({
            "day": day_name,
            "sub": "Today" if i == 0 else None,
            "icon": d_icon,
            "temp": f"{max_str} {min_str}",
            "rain": f"{rain_p}%" if (rain_p is not None and rain_p > 15) else None,
            "active": i == 0
        })

    aqi_val = aqi_curr.get("us_aqi", 42)
    if aqi_val is None:
        aqi_val = 42

    raw_uv = aqi_curr.get("uv_index")
    if raw_uv is None:
        daily_uv = daily.get("uv_index_max", [3])
        raw_uv = daily_uv[0] if (daily_uv and len(daily_uv) > 0 and daily_uv[0] is not None) else 3
    uv_val = raw_uv if raw_uv is not None else 3

    sunrise_str = "6:20 AM"
    if daily.get("sunrise") and len(daily["sunrise"]) > 0:
        try:
            sunrise_str = datetime.fromisoformat(daily["sunrise"][0]).strftime("%I:%M %p").lstrip("0")
        except Exception:
            sunrise_str = "6:20 AM"

    sunset_str = "6:15 PM"
    if daily.get("sunset") and len(daily["sunset"]) > 0:
        try:
            sunset_str = datetime.fromisoformat(daily["sunset"][0]).strftime("%I:%M %p").lstrip("0")
        except Exception:
            sunset_str = "6:15 PM"

    loc_str = f"{city}, {country}".strip(", ") if country else city

    return {
        "city": city,
        "country": country,
        "location": loc_str,
        "lat": lat,
        "lon": lon,
        "time": datetime.now().strftime("%a, %b %d • %I:%M %p"),
        "temperature": round(curr.get("temperature_2m", 24)),
        "apparent_temperature": round(curr.get("apparent_temperature", 25)),
        "condition": condition_text,
        "icon": icon,
        "humidity": f"{curr.get('relative_humidity_2m', 70)}%",
        "wind": f"{round(curr.get('wind_speed_10m', 10))} km/h",
        "pressure": f"{round(curr.get('surface_pressure', 1012))} hPa",
        "visibility": "10 km",
        "uv_index": round(uv_val, 1),
        "uv_label": "Moderate" if uv_val <= 5 else ("High" if uv_val <= 8 else "Very High"),
        "aqi": round(aqi_val),
        "aqi_label": "Good" if aqi_val <= 50 else ("Moderate" if aqi_val <= 100 else "Unhealthy"),
        "sunrise": sunrise_str,
        "sunset": sunset_str,
        "hourly": hourly_items,
        "forecast": seven_days,
        "history": {
            "dates": hist.get("daily", {}).get("time", []),
            "max_temps": hist.get("daily", {}).get("temperature_2m_max", []),
            "min_temps": hist.get("daily", {}).get("temperature_2m_min", []),
            "rain_sum": hist.get("daily", {}).get("precipitation_sum", [])
        },
        # Backwards compatibility fields for direct raw access
        "current": curr,
        "daily": daily,
        "raw_hourly": hourly,
        "raw_aqi": aqi_curr
    }

# --- Legacy & Supplementary Service Handlers ---

async def get_weather(lat: float, lon: float, city_name: str = None):
    cache_key = f"weather:{round(lat, 2)}:{round(lon, 2)}"
    cached = get_cached(cache_key)
    if cached is not None:
        return cached

    params = {
        "latitude": lat,
        "longitude": lon,
        "current": "temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation,weather_code,cloud_cover,is_day,uv_index",
        "hourly": "precipitation_probability,temperature_2m,uv_index",
        "forecast_days": 2,
        "timezone": "auto"
    }
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(WEATHER_URL, params=params)
            data = response.json()
            if "error" in data and data["error"]:
                raise RuntimeError(data.get("reason", "Weather API error"))
            set_cached(cache_key, data)
            return data
    except Exception:
        if city_name:
            fallback_data = await get_weather_fallback(city_name)
            set_cached(cache_key, fallback_data)
            return fallback_data
        raise

async def get_aqi(lat: float, lon: float):
    cache_key = f"aqi:{round(lat, 2)}:{round(lon, 2)}"
    cached = get_cached(cache_key)
    if cached is not None:
        return cached

    params = {
        "latitude": lat,
        "longitude": lon,
        "current": "us_aqi,pm2_5,pm10"
    }
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(AIR_QUALITY_URL, params=params)
            data = response.json()
            if "error" in data and data["error"]:
                return {}
            set_cached(cache_key, data)
            return data
    except Exception:
        return {}

async def get_complete_weather_data(lat: float, lon: float, city_name: str = "Bengaluru", country: str = "India"):
    return await fetch_weather_and_metrics(lat, lon, city_name, country)

async def get_aviation_data(lat: float, lon: float):
    cache_key = f"aviation:{round(lat, 2)}:{round(lon, 2)}"
    cached = get_cached(cache_key)
    if cached is not None:
        return cached

    params = {
        "latitude": lat,
        "longitude": lon,
        "current": "wind_speed_10m,wind_direction_10m,visibility,cloud_cover",
        "hourly": "wind_speed_80m,wind_speed_120m,visibility",
        "forecast_days": 1,
        "timezone": "auto"
    }
    async with httpx.AsyncClient(timeout=10.0) as client:
        response = await client.get(WEATHER_URL, params=params)
        data = response.json()
        set_cached(cache_key, data)
        return data

async def get_marine_data(lat: float, lon: float):
    cache_key = f"marine:{round(lat, 2)}:{round(lon, 2)}"
    cached = get_cached(cache_key)
    if cached is not None:
        return cached

    url = "https://marine-api.open-meteo.com/v1/marine"
    params = {
        "latitude": lat,
        "longitude": lon,
        "current": "wave_height,wave_direction,wave_period",
        "forecast_days": 1,
        "timezone": "auto"
    }
    async with httpx.AsyncClient(timeout=10.0) as client:
        response = await client.get(url, params=params)
        data = response.json()
        set_cached(cache_key, data)
        return data

async def get_agriculture_data(lat: float, lon: float):
    cache_key = f"agri:{round(lat, 2)}:{round(lon, 2)}"
    cached = get_cached(cache_key)
    if cached is not None:
        return cached

    params = {
        "latitude": lat,
        "longitude": lon,
        "current": "soil_moisture_0_to_1cm,soil_temperature_0cm",
        "hourly": "evapotranspiration,precipitation",
        "forecast_days": 1,
        "timezone": "auto"
    }
    async with httpx.AsyncClient(timeout=10.0) as client:
        response = await client.get(WEATHER_URL, params=params)
        data = response.json()
        set_cached(cache_key, data)
        return data

async def get_historical_weather(lat: float, lon: float, days: int = 30):
    cache_key = f"history:{round(lat, 2)}:{round(lon, 2)}:{days}"
    cached = get_cached(cache_key)
    if cached is not None:
        return cached

    end_date = datetime.now(timezone.utc).date() - timedelta(days=1)
    start_date = end_date - timedelta(days=days)

    params = {
        "latitude": lat,
        "longitude": lon,
        "start_date": start_date.isoformat(),
        "end_date": end_date.isoformat(),
        "daily": "temperature_2m_max,temperature_2m_min,precipitation_sum",
        "timezone": "auto"
    }
    async with httpx.AsyncClient(timeout=10.0) as client:
        response = await client.get(HISTORICAL_URL, params=params)
        data = response.json()
        if "error" in data and data["error"]:
            raise RuntimeError(data.get("reason", "Historical weather API error"))
        set_cached(cache_key, data)
        return data

WEATHERAPI_KEY = os.getenv("WEATHERAPI_KEY", "d0996b65220547d8a3d184319262009")

async def get_weather_fallback(city: str):
    url = "http://api.weatherapi.com/v1/forecast.json"
    params = {
        "key": WEATHERAPI_KEY,
        "q": city,
        "days": 2,
        "aqi": "yes",
        "alerts": "no"
    }
    async with httpx.AsyncClient(timeout=10.0) as client:
        response = await client.get(url, params=params)
        data = response.json()
        if "error" in data:
            raise RuntimeError(data["error"].get("message", "Fallback weather API error"))

        current = data.get("current", {})
        air_quality = current.get("air_quality", {})
        forecast_days = data.get("forecast", {}).get("forecastday", [])
        forecast_hours = []
        if len(forecast_days) > 0:
            forecast_hours += forecast_days[0].get("hour", [])
        if len(forecast_days) > 1:
            forecast_hours += forecast_days[1].get("hour", [])

        return {
            "current": {
                "temperature_2m": current.get("temp_c"),
                "relative_humidity_2m": current.get("humidity"),
                "wind_speed_10m": current.get("wind_kph"),
                "precipitation": current.get("precip_mm", 0),
                "weather_code": 61 if (current.get("precip_mm") or 0) > 0 else (3 if (current.get("cloud") or 0) > 50 else 0),
                "cloud_cover": current.get("cloud", 0),
                "is_day": current.get("is_day", 1),
                "uv_index": current.get("uv", 0),
                "apparent_temperature": current.get("feelslike_c", current.get("temp_c")),
                "surface_pressure": current.get("pressure_mb", 1013),
                "wind_direction_10m": current.get("wind_degree", 0),
            },
            "hourly": {
                "time": [h["time"].replace(" ", "T") for h in forecast_hours],
                "precipitation_probability": [h.get("chance_of_rain", 0) for h in forecast_hours],
                "temperature_2m": [h.get("temp_c") for h in forecast_hours],
                "uv_index": [h.get("uv", 0) for h in forecast_hours],
            },
            "aqi": {
                "us_aqi": int(air_quality.get("us-epa-index", 1) * 35),
                "pm2_5": air_quality.get("pm2_5", 0),
                "pm10": air_quality.get("pm10", 0)
            }
        }
