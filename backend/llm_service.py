import json
import os
import re
from dotenv import load_dotenv
from groq import Groq

load_dotenv()

_client = None

# Active Groq models in preference order (llama-3.3-70b-versatile was retired for free/dev tiers in Aug 2026)
def get_model_candidates():
    configured = os.getenv("GROQ_MODEL", "").strip()
    defaults = ["openai/gpt-oss-120b", "openai/gpt-oss-20b"]
    return [m for m in ([configured] + defaults) if m]


def get_groq_client():
    global _client
    api_key = os.getenv("GROQ_API_KEY", "").strip()
    if not api_key:
        return None
    if _client is None:
        _client = Groq(api_key=api_key)
    return _client


def create_chat_completion(messages, temperature=0.5, max_tokens=300):
    client = get_groq_client()
    if client is None:
        raise RuntimeError("GROQ_API_KEY is not configured")

    last_err = None
    for model in get_model_candidates():
        extra_kwargs = {}
        if model.startswith("openai/gpt-oss-"):
            extra_kwargs["reasoning_effort"] = "low"
        try:
            response = client.chat.completions.create(
                model=model,
                messages=messages,
                temperature=temperature,
                max_tokens=max_tokens,
                **extra_kwargs,
            )
            content = (response.choices[0].message.content or "").strip()
            if content:
                return content, model
        except TypeError:
            # Older groq SDK without reasoning_effort parameter
            try:
                response = client.chat.completions.create(
                    model=model,
                    messages=messages,
                    temperature=temperature,
                    max_tokens=max_tokens,
                )
                content = (response.choices[0].message.content or "").strip()
                if content:
                    return content, model
            except Exception as e2:
                last_err = e2
                print(f"[Groq] Model '{model}' failed: {e2}")
                continue
        except Exception as e:
            last_err = e
            print(f"[Groq] Model '{model}' failed: {e}")
            continue
    raise RuntimeError(f"All Groq models failed: {last_err}")


def _extract_json_object(text: str):
    cleaned = text.replace("```json", "").replace("```", "").strip()
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", cleaned, re.DOTALL)
        if match:
            return json.loads(match.group(0))
        raise


def extract_intent(user_query: str):
    prompt = f"""Extract the city/location and what the user wants to know from this weather query.
Respond ONLY with valid JSON in this exact format, nothing else:
{{"city": "<city name>", "intent": "<short description of what they want>"}}

Query: "{user_query}"
"""
    try:
        text, _ = create_chat_completion(
            messages=[{"role": "user", "content": prompt}],
            temperature=0,
            max_tokens=150,
        )
        return _extract_json_object(text)
    except json.JSONDecodeError:
        return {"city": None, "intent": user_query}
    except Exception as e:
        raise RuntimeError(f"LLM intent extraction failed: {str(e)}")


ROLE_INSTRUCTIONS = {
    "General": (
        "You are speaking to a General User. Focus on temperature, rain, wind, forecast, "
        "and everyday travel/weather precautions (e.g., umbrella, clothing, commute)."
    ),
    "Agriculture": (
        "You are speaking in Agriculture Mode. Focus on rainfall, temperature, humidity, wind, "
        "soil moisture/temperature/evapotranspiration if present, weather suitability for outdoor farm activities, "
        "irrigation considerations, and general crop-weather considerations. "
        "Avoid giving overly specific or unsafe agronomic prescriptions without local soil/crop data."
    ),
    "Marine": (
        "You are speaking in Marine & Coastal Mode. Focus on wind, storms, coastal weather, "
        "wave height/period/direction if provided, visibility, and severe weather safety. "
        "If wave data is unavailable (e.g. inland city), state that clearly rather than guessing."
    ),
    "Marine & Coastal": (
        "You are speaking in Marine & Coastal Mode. Focus on wind, storms, coastal weather, "
        "wave height/period/direction if provided, visibility, and severe weather safety. "
        "If wave data is unavailable (e.g. inland city), state that clearly rather than guessing."
    ),
    "Aviation": (
        "You are speaking in Aviation Mode. Focus on wind speed/direction (surface and altitude if present), "
        "visibility, precipitation, cloud cover, thunderstorms, and severe weather. "
        "Include a clear, concise reminder that this is an informational prototype and does not replace official aviation weather briefings (METAR/TAF)."
    ),
    "Smart City": (
        "You are speaking in Smart City Mode. Focus on rainfall, heavy rainfall risk, "
        "weather-related urban disruption, potential waterlogging/flood risk (without inventing unverified street names), "
        "weather alerts, and infrastructure/commute monitoring."
    ),
}

LANGUAGE_NAMES = {
    "English": "English",
    "Kannada": "Kannada",
    "ಕನ್ನಡ": "Kannada",
    "Hindi": "Hindi",
    "हिंदी": "Hindi",
}


def explain_weather(
    user_query: str,
    weather_data: dict,
    role: str = "General",
    extra_data: dict = None,
    language: str = "English",
    aqi_data: dict = None,
    is_followup: bool = False,
):
    role_instruction = ROLE_INSTRUCTIONS.get(role, ROLE_INSTRUCTIONS["General"])
    language_name = LANGUAGE_NAMES.get(language, "English")

    combined_data = {"core_weather": weather_data}
    if aqi_data:
        combined_data["air_quality"] = aqi_data
    if extra_data:
        combined_data["role_specific_data"] = extra_data

    if is_followup:
        prompt = f"""You are a sharp, helpful weather assistant speaking in {role} mode.
Answer ONLY the user's specific question directly and concisely (2 to 4 plain-text sentences; no markdown headers, no bullet lists, no tables).

{role_instruction}

Respond ENTIRELY in {language_name}. Do not mix in English unless it is a proper noun (like a city name) or standard units (°C, km/h, hPa, km, AQI, UV, mm, m³/m³, METAR/TAF).

User question: "{user_query}"

Real telemetry data (use ONLY these numbers; never invent values):
{json.dumps(combined_data)}

Do NOT repeat a full general briefing — directly answer "{user_query}" with exact relevant numbers and one practical takeaway.
"""
        max_tok = 450
    else:
        prompt = f"""You are a senior meteorologist and WeatherGPT intelligence engine speaking in {role} mode. A user asked: "{user_query}"

{role_instruction}

Respond ENTIRELY in {language_name}. Do not mix in English unless it is a proper noun (like a city name) or standard units (°C, km/h, hPa, km, AQI, UV, mm, m³/m³, METAR/TAF).

Here is the ONLY weather data you are allowed to use (do NOT invent or contradict any number):
{json.dumps(combined_data)}

FORMAT & DEPTH RULES:
- Deliver a thorough, genuinely insightful regional weather briefing organized into 3 to 4 concise plain-text paragraphs separated by blank lines (no markdown headers, no bold syntax, no bullet lists, no tables).
- Paragraph 1 (Current Atmosphere & Conditions): cover temperature, feels-like, sky condition, humidity, pressure, visibility, and immediate comfort/exposure feel for the region.
- Paragraph 2 (Remaining-Day Trajectory & Extremes): summarize how the next 12 hours evolve (temperature range/swing, peak rain probability and likely timing window, wind behavior, sunrise/sunset/daylight context).
- Paragraph 3 (Air Quality, UV & Regional Risks): cover AQI/pollutants (PM2.5/PM10 if present) with practical health guidance, UV exposure window, and any active weather hazards/alerts.
- Paragraph 4 (Role-Specific Action Plan & Multi-Day Outlook): give specific, responsible operational guidance tailored to {role} mode (mentioning soil/ET0, wave height/period, 80m/120m winds & cloud cover, or urban drainage/disruption as relevant when present in the data) plus a quick look at tomorrow and the 7-day trend.

Now write the response using only the real telemetry provided.
"""
        max_tok = 950

    content, _ = create_chat_completion(
        messages=[{"role": "user", "content": prompt}],
        temperature=0.4,
        max_tokens=max_tok,
    )
    return content
