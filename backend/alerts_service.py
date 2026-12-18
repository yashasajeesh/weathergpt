def generate_alerts(weather_data: dict, role: str = "General", aqi_data: dict = None):
    alerts = []
    current = (weather_data or {}).get("current") or {}
    hourly = (weather_data or {}).get("hourly") or {}

    temp = current.get("temperature_2m")
    wind = current.get("wind_speed_10m")
    precip_now = current.get("precipitation") or 0

    # Check UV from current, AQI data, or current hour of hourly UV
    uv = current.get("uv_index")
    if uv is None and aqi_data:
        uv = aqi_data.get("uv_index")
    if uv is None:
        hourly_uv = [v for v in (hourly.get("uv_index") or [])[:12] if v is not None]
        if hourly_uv:
            uv = hourly_uv[0]

    rain_probs_raw = (hourly.get("precipitation_probability") or [])[:12]
    rain_probs = [p for p in rain_probs_raw if p is not None]
    max_rain_next_12h = max(rain_probs) if rain_probs else 0

    if max_rain_next_12h >= 70:
        alerts.append({
            "level": "high",
            "title": "Heavy rain likely",
            "message": f"Rain probability reaches {max_rain_next_12h}% in the next 12 hours. Risk of waterlogging in low-lying areas.",
        })
    elif max_rain_next_12h >= 40:
        alerts.append({
            "level": "moderate",
            "title": "Rain expected",
            "message": f"Rain probability up to {max_rain_next_12h}% in the next 12 hours. Keep rain gear handy.",
        })

    if wind is not None and wind >= 40:
        alerts.append({
            "level": "high",
            "title": "Strong wind advisory",
            "message": f"Current wind speed is {wind} km/h. Secure loose outdoor items and drive carefully.",
        })

    if temp is not None:
        if temp >= 38:
            alerts.append({
                "level": "high",
                "title": "Extreme heat",
                "message": f"Temperature is {temp}°C. Stay hydrated and avoid prolonged sun exposure.",
            })
        elif temp <= 8:
            alerts.append({
                "level": "moderate",
                "title": "Cold conditions",
                "message": f"Temperature is {temp}°C. Dress warmly, especially early morning and night.",
            })

    # UV Index alerts
    if uv is not None:
        if uv >= 8:
            alerts.append({
                "level": "high",
                "title": "Very High UV Index",
                "message": f"UV Index is {uv}. High risk of harm from unprotected sun exposure. Wear SPF 30+ sunscreen, sunglasses, and protective clothing.",
            })
        elif uv >= 6:
            alerts.append({
                "level": "moderate",
                "title": "High UV Index",
                "message": f"UV Index is {uv}. Protection against sun damage is needed. Seek shade during midday peak hours.",
            })

    # AQI (Air Quality) alerts
    if aqi_data:
        us_aqi = aqi_data.get("us_aqi")
        pm2_5 = aqi_data.get("pm2_5")
        if us_aqi is not None:
            if us_aqi >= 150:
                alerts.append({
                    "level": "high",
                    "title": "Unhealthy Air Quality (AQI)",
                    "message": (
                        f"US AQI is {us_aqi}"
                        + (f" (PM2.5: {pm2_5} µg/m³)" if pm2_5 is not None else "")
                        + ". Everyone may experience health effects. Limit outdoor exertion and consider wearing an N95 mask."
                    ),
                })
            elif us_aqi >= 100:
                alerts.append({
                    "level": "moderate",
                    "title": "AQI: Sensitive Groups Caution",
                    "message": f"US AQI is {us_aqi}. People with respiratory conditions, elderly, and children should limit prolonged outdoor exertion.",
                })

    if precip_now > 0:
        alerts.append({
            "level": "low",
            "title": "Currently raining",
            "message": f"Precipitation of {precip_now} mm is being recorded right now.",
        })

    if not alerts:
        alerts.append({
            "level": "none",
            "title": "No active alerts",
            "message": "Conditions look normal based on current data. No thresholds exceeded.",
        })

    return alerts
