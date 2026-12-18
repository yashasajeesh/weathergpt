# backend/weather_service.py
import asyncio
import os
from datetime import datetime, timedelta, timezone
import httpx
from cache import get_cached, set_cached

GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"
WEATHER_URL = "https://api.open-meteo.com/v1/forecast"
AIR_QUALITY_URL = "https://air-quality-api.open-meteo.com/v1/air-quality"
HISTORICAL_URL = "https://archive-api.open-meteo.com/v1/archive"
MARINE_URL = "https://marine-api.open-meteo.com/v1/marine"

COMPASS_DIRS = [
    "N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
    "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW",
]


def degrees_to_compass(deg):
    if deg is None:
        return ""
    try:
        idx = int((float(deg) + 11.25) / 22.5) % 16
        return COMPASS_DIRS[idx]
    except (TypeError, ValueError):
        return ""


def safe_round(val, default=0, ndigits=None):
    if val is None:
        return default
    try:
        num = float(val)
        return round(num, ndigits) if ndigits is not None else round(num)
    except (TypeError, ValueError):
        return default


def get_uv_label(uv_val):
    uv = safe_round(uv_val, 0, 1)
    if uv <= 2:
        return "Low"
    if uv <= 5:
        return "Moderate"
    if uv <= 7:
        return "High"
    if uv <= 10:
        return "Very High"
    return "Extreme"


def get_aqi_label(aqi_val):
    aqi = safe_round(aqi_val, 0)
    if aqi <= 50:
        return "Good"
    if aqi <= 100:
        return "Moderate"
    if aqi <= 150:
        return "Sensitive"
    if aqi <= 200:
        return "Unhealthy"
    if aqi <= 300:
        return "Very Unhealthy"
    return "Hazardous"


def format_time_12h(iso_str, fallback="--:--"):
    if not iso_str:
        return fallback
    try:
        dt = datetime.fromisoformat(iso_str)
        return dt.strftime("%I:%M %p").lstrip("0")
    except (TypeError, ValueError):
        return fallback


def format_hour_12h(iso_str, index=0):
    if index == 0:
        return "Now"
    if not iso_str:
        return f"+{index}h"
    try:
        dt = datetime.fromisoformat(iso_str)
        return dt.strftime("%I %p").lstrip("0")
    except (TypeError, ValueError):
        return f"+{index}h"


def weather_code_to_desc(code, is_day=1):
    clear_icon = "☀️" if is_day else "🌙"
    mainly_clear_icon = "🌤️" if is_day else "🌙"
    partly_cloudy_icon = "⛅" if is_day else "☁️"
    mapping = {
        0: ("Clear Sky", clear_icon),
        1: ("Mainly Clear", mainly_clear_icon),
        2: ("Partly Cloudy", partly_cloudy_icon),
        3: ("Overcast", "☁️"),
        45: ("Fog", "🌫️"),
        48: ("Rime Fog", "🌫️"),
        51: ("Light Drizzle", "🌦️"),
        53: ("Drizzle", "🌦️"),
        55: ("Dense Drizzle", "🌧️"),
        56: ("Freezing Drizzle", "🌧️"),
        57: ("Dense Freezing Drizzle", "🌧️"),
        61: ("Slight Rain", "🌧️"),
        63: ("Moderate Rain", "🌧️"),
        65: ("Heavy Rain", "🌧️"),
        66: ("Freezing Rain", "🌧️"),
        67: ("Heavy Freezing Rain", "🌧️"),
        71: ("Slight Snow", "🌨️"),
        73: ("Moderate Snow", "❄️"),
        75: ("Heavy Snow", "❄️"),
        77: ("Snow Grains", "❄️"),
        80: ("Light Showers", "🌦️"),
        81: ("Rain Showers", "🌧️"),
        82: ("Heavy Showers", "⛈️"),
        85: ("Snow Showers", "🌨️"),
        86: ("Heavy Snow Showers", "❄️"),
        95: ("Thunderstorm", "⛈️"),
        96: ("Thunderstorm with Hail", "⛈️"),
        99: ("Severe Hailstorm", "⛈️"),
    }
    return mapping.get(code, ("Partly Cloudy", partly_cloudy_icon))


async def get_coordinates(city: str):
    if not city or not city.strip():
        raise ValueError("City name is required")

    cache_key = f"geo:{city.lower().strip()}"
    cached = get_cached(cache_key)
    if cached is not None:
        return cached

    async with httpx.AsyncClient(timeout=10.0) as client:
        res = await client.get(
            GEOCODING_URL,
            params={"name": city.strip(), "count": 1, "language": "en", "format": "json"},
        )
        res.raise_for_status()
        data = res.json()
        results = data.get("results") or []
        if not results:
            raise ValueError(f"City '{city}' not found")
        result = results[0]
        location = {
            "name": result.get("name"),
            "country": result.get("country", ""),
            "admin1": result.get("admin1", ""),
            "lat": result.get("latitude"),
            "lon": result.get("longitude"),
        }
        set_cached(cache_key, location)
        return location


async def fetch_weather_and_metrics(lat: float, lon: float, city_name: str, country: str):
    cache_key = f"metrics:{round(lat, 2)}:{round(lon, 2)}"
    cached = get_cached(cache_key)
    if cached is not None:
        return cached

    weather_params = {
        "latitude": lat,
        "longitude": lon,
        "current": (
            "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,"
            "precipitation,weather_code,surface_pressure,wind_speed_10m,"
            "wind_direction_10m,visibility"
        ),
        "hourly": "temperature_2m,precipitation_probability,weather_code,is_day",
        "daily": (
            "weather_code,temperature_2m_max,temperature_2m_min,"
            "precipitation_probability_max,sunrise,sunset,uv_index_max"
        ),
        "timezone": "auto",
        "forecast_days": 7,
    }

    aqi_params = {
        "latitude": lat,
        "longitude": lon,
        "current": "us_aqi,uv_index,pm2_5,pm10",
        "timezone": "auto",
    }

    async with httpx.AsyncClient(timeout=8.0) as client:
        w_res, aqi_res = await asyncio.gather(
            client.get(WEATHER_URL, params=weather_params),
            client.get(AIR_QUALITY_URL, params=aqi_params),
            return_exceptions=True,
        )

    if isinstance(w_res, Exception):
        raise RuntimeError(f"Weather API request failed: {w_res}")
    w_res.raise_for_status()
    w_data = w_res.json()
    if w_data.get("error"):
        raise RuntimeError(w_data.get("reason", "Weather API returned an error"))
    if not w_data.get("current"):
        raise RuntimeError("Weather API returned incomplete current telemetry")

    aqi_data = {}
    if not isinstance(aqi_res, Exception) and aqi_res.status_code == 200:
        parsed_aqi = aqi_res.json()
        if not parsed_aqi.get("error"):
            aqi_data = parsed_aqi

    payload = format_weather_payload(w_data, aqi_data, {}, city_name, country, lat, lon)
    set_cached(cache_key, payload)
    return payload


def _find_current_hour_index(hourly_times, current_time_iso):
    if not hourly_times:
        return 0
    if current_time_iso and len(current_time_iso) >= 13:
        target_prefix = current_time_iso[:13]
        for idx, t in enumerate(hourly_times):
            if isinstance(t, str) and t.startswith(target_prefix):
                return idx
    return 0


def format_weather_payload(w, aqi, hist, city, country, lat, lon):
    curr = w.get("current") or {}
    daily = w.get("daily") or {}
    hourly = w.get("hourly") or {}
    aqi_curr = (aqi or {}).get("current") or {}

    is_day = curr.get("is_day", 1)
    if is_day is None:
        is_day = 1

    curr_time_iso = curr.get("time")
    local_hour = None
    time_display = datetime.now().strftime("%a, %b %d • %I:%M %p")
    if curr_time_iso:
        try:
            city_dt = datetime.fromisoformat(curr_time_iso)
            local_hour = city_dt.hour
            time_display = city_dt.strftime("%a, %b %d • %I:%M %p").replace(" 0", " ")
        except (TypeError, ValueError):
            pass

    condition_text, icon = weather_code_to_desc(curr.get("weather_code", 0), is_day=is_day)

    # Format Hourly (24 entries starting at the city's current hour)
    all_h_times = hourly.get("time") or []
    start_idx = _find_current_hour_index(all_h_times, curr_time_iso)
    end_idx = start_idx + 24

    times = all_h_times[start_idx:end_idx]
    temps = (hourly.get("temperature_2m") or [])[start_idx:end_idx]
    rains = (hourly.get("precipitation_probability") or [])[start_idx:end_idx]
    codes = (hourly.get("weather_code") or [])[start_idx:end_idx]
    h_is_day = (hourly.get("is_day") or [])[start_idx:end_idx]

    hourly_items = []
    for i in range(len(times)):
        t_label = format_hour_12h(times[i], index=i)
        slot_is_day = h_is_day[i] if (i < len(h_is_day) and h_is_day[i] is not None) else is_day
        _, h_icon = weather_code_to_desc(
            codes[i] if i < len(codes) else 0,
            is_day=slot_is_day,
        )
        rain_val = rains[i] if i < len(rains) else None
        raw_t = temps[i] if i < len(temps) else None
        temp_c = round(raw_t) if raw_t is not None else None
        hourly_items.append({
            "time": t_label,
            "temp": f"{temp_c}°" if temp_c is not None else "--",
            "temp_c": temp_c,
            "icon": h_icon,
            "rain": f"{round(rain_val)}%" if (rain_val is not None and rain_val > 10) else None,
            "rain_prob": round(rain_val) if rain_val is not None else 0,
        })

    # Format 7 Days
    seven_days = []
    d_times = daily.get("time") or []
    d_max = daily.get("temperature_2m_max") or []
    d_min = daily.get("temperature_2m_min") or []
    d_codes = daily.get("weather_code") or []
    d_rain = daily.get("precipitation_probability_max") or []

    for i in range(len(d_times)):
        try:
            day_name = datetime.fromisoformat(d_times[i]).strftime("%a")
        except (TypeError, ValueError):
            day_name = f"Day {i + 1}"
        _, d_icon = weather_code_to_desc(d_codes[i] if i < len(d_codes) else 0, is_day=1)
        raw_max = d_max[i] if i < len(d_max) else None
        raw_min = d_min[i] if i < len(d_min) else None
        max_c = round(raw_max) if raw_max is not None else None
        min_c = round(raw_min) if raw_min is not None else None
        max_str = f"{max_c}°" if max_c is not None else "--"
        min_str = f"{min_c}°" if min_c is not None else "--"
        rain_p = d_rain[i] if i < len(d_rain) else None
        seven_days.append({
            "day": day_name,
            "sub": "Today" if i == 0 else None,
            "icon": d_icon,
            "temp": f"{max_str} {min_str}",
            "max_c": max_c,
            "min_c": min_c,
            "rain": f"{round(rain_p)}%" if (rain_p is not None and rain_p > 15) else None,
            "rain_prob": round(rain_p) if rain_p is not None else 0,
            "active": i == 0,
        })

    aqi_raw = aqi_curr.get("us_aqi")
    aqi_val = safe_round(aqi_raw, None)

    uv_raw = aqi_curr.get("uv_index")
    if uv_raw is None:
        daily_uv = daily.get("uv_index_max") or []
        uv_raw = daily_uv[0] if (daily_uv and daily_uv[0] is not None) else 0
    uv_val = safe_round(uv_raw, 0, 1)

    sunrise_list = daily.get("sunrise") or []
    sunset_list = daily.get("sunset") or []
    sunrise_str = format_time_12h(sunrise_list[0] if sunrise_list else None, "6:20 AM")
    sunset_str = format_time_12h(sunset_list[0] if sunset_list else None, "6:15 PM")

    temp_c = safe_round(curr.get("temperature_2m"), None)
    feels_c = safe_round(curr.get("apparent_temperature"), temp_c)
    humidity_raw = curr.get("relative_humidity_2m")
    wind_raw = curr.get("wind_speed_10m")
    wind_dir = degrees_to_compass(curr.get("wind_direction_10m"))
    pressure_raw = curr.get("surface_pressure")
    vis_raw = curr.get("visibility")

    if vis_raw is not None:
        vis_km = round(float(vis_raw) / 1000, 1)
        vis_str = f"{int(vis_km) if vis_km.is_integer() else vis_km} km"
    else:
        vis_str = "10 km"

    wind_str = f"{safe_round(wind_raw, 0)} km/h" if wind_raw is not None else "--"
    if wind_str != "--" and wind_dir:
        wind_str = f"{wind_str} {wind_dir}"

    loc_str = f"{city}, {country}".strip(", ") if country else city

    hist_daily = (hist or {}).get("daily") or {}

    return {
        "city": city,
        "country": country,
        "location": loc_str,
        "lat": lat,
        "lon": lon,
        "timezone": w.get("timezone", ""),
        "time": time_display,
        "local_time_iso": curr_time_iso,
        "local_hour": local_hour,
        "is_day": is_day,
        "temperature": temp_c,
        "apparent_temperature": feels_c,
        "condition": condition_text,
        "icon": icon,
        "humidity": f"{safe_round(humidity_raw, 0)}%" if humidity_raw is not None else "--",
        "wind": wind_str,
        "wind_dir": wind_dir,
        "pressure": f"{safe_round(pressure_raw, 0)} hPa" if pressure_raw is not None else "--",
        "visibility": vis_str,
        "uv_index": uv_val,
        "uv_label": get_uv_label(uv_val),
        "aqi": aqi_val,
        "aqi_label": get_aqi_label(aqi_val) if aqi_val is not None else "Unavailable",
        "pm2_5": aqi_curr.get("pm2_5"),
        "pm10": aqi_curr.get("pm10"),
        "sunrise": sunrise_str,
        "sunset": sunset_str,
        "hourly": hourly_items,
        "forecast": seven_days,
        "history": {
            "dates": hist_daily.get("time", []),
            "max_temps": hist_daily.get("temperature_2m_max", []),
            "min_temps": hist_daily.get("temperature_2m_min", []),
            "rain_sum": hist_daily.get("precipitation_sum", []),
        },
        # Backwards compatibility fields for direct raw access
        "current": curr,
        "daily": daily,
        "raw_hourly": hourly,
        "raw_aqi": aqi_curr,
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
        "current": "temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation,weather_code,cloud_cover,is_day",
        "hourly": "precipitation_probability,temperature_2m,uv_index",
        "forecast_days": 2,
        "timezone": "auto",
    }
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(WEATHER_URL, params=params)
            response.raise_for_status()
            data = response.json()
            if data.get("error"):
                raise RuntimeError(data.get("reason", "Weather API error"))
            set_cached(cache_key, data)
            return data
    except Exception:
        if city_name and WEATHERAPI_KEY:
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
        "current": "us_aqi,uv_index,pm2_5,pm10",
    }
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(AIR_QUALITY_URL, params=params)
            if response.status_code != 200:
                return {}
            data = response.json()
            if data.get("error"):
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
        "timezone": "auto",
    }
    async with httpx.AsyncClient(timeout=10.0) as client:
        response = await client.get(WEATHER_URL, params=params)
        response.raise_for_status()
        data = response.json()
        if data.get("error"):
            raise RuntimeError(data.get("reason", "Aviation API error"))
        set_cached(cache_key, data)
        return data


async def get_marine_data(lat: float, lon: float):
    cache_key = f"marine:{round(lat, 2)}:{round(lon, 2)}"
    cached = get_cached(cache_key)
    if cached is not None:
        return cached

    params = {
        "latitude": lat,
        "longitude": lon,
        "current": "wave_height,wave_direction,wave_period",
        "forecast_days": 1,
        "timezone": "auto",
    }
    async with httpx.AsyncClient(timeout=10.0) as client:
        response = await client.get(MARINE_URL, params=params)
        response.raise_for_status()
        data = response.json()
        if data.get("error"):
            raise RuntimeError(data.get("reason", "Marine API error"))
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
        "timezone": "auto",
    }
    async with httpx.AsyncClient(timeout=10.0) as client:
        response = await client.get(WEATHER_URL, params=params)
        response.raise_for_status()
        data = response.json()
        if data.get("error"):
            raise RuntimeError(data.get("reason", "Agriculture API error"))
        set_cached(cache_key, data)
        return data


async def get_historical_weather(lat: float, lon: float, days: int = 30):
    days = max(1, min(int(days), 365))
    cache_key = f"history:{round(lat, 2)}:{round(lon, 2)}:{days}"
    cached = get_cached(cache_key)
    if cached is not None:
        return cached

    end_date = datetime.now(timezone.utc).date() - timedelta(days=1)
    start_date = end_date - timedelta(days=days - 1)

    params = {
        "latitude": lat,
        "longitude": lon,
        "start_date": start_date.isoformat(),
        "end_date": end_date.isoformat(),
        "daily": "temperature_2m_max,temperature_2m_min,precipitation_sum",
        "timezone": "auto",
    }
    async with httpx.AsyncClient(timeout=12.0) as client:
        response = await client.get(HISTORICAL_URL, params=params)
        response.raise_for_status()
        data = response.json()
        if data.get("error"):
            raise RuntimeError(data.get("reason", "Historical weather API error"))
        set_cached(cache_key, data)
        return data


WEATHERAPI_KEY = os.getenv("WEATHERAPI_KEY", "")


async def get_weather_fallback(city: str):
    if not WEATHERAPI_KEY:
        raise RuntimeError("WEATHERAPI_KEY is not configured")

    url = "https://api.weatherapi.com/v1/forecast.json"
    params = {
        "key": WEATHERAPI_KEY,
        "q": city,
        "days": 2,
        "aqi": "yes",
        "alerts": "no",
    }
    async with httpx.AsyncClient(timeout=10.0) as client:
        response = await client.get(url, params=params)
        response.raise_for_status()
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

        epa_index = air_quality.get("us-epa-index")
        us_aqi_est = int(epa_index * 35) if epa_index is not None else 42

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
                "us_aqi": us_aqi_est,
                "pm2_5": air_quality.get("pm2_5", 0),
                "pm10": air_quality.get("pm10", 0),
            },
        }
