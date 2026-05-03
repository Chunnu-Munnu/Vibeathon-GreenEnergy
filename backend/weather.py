import datetime
import time
from typing import Optional

import httpx

from config import LATITUDE, LONGITUDE, WEATHER_TIMEZONE

_weather_cache = {"data": None, "fetched_at": 0}


def open_meteo_url() -> str:
    return (
        "https://api.open-meteo.com/v1/forecast"
        f"?latitude={LATITUDE}&longitude={LONGITUDE}"
        "&current=cloud_cover,direct_radiation,weather_code"
        f"&timezone={WEATHER_TIMEZONE}"
    )


async def get_weather() -> dict:
    now = time.time()
    if _weather_cache["data"] and now - _weather_cache["fetched_at"] < 300:
        return _weather_cache["data"]

    url = open_meteo_url()
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            response = await client.get(url)
            response.raise_for_status()
            raw = response.json()
        current = raw.get("current", {})
        data = {
            "cloud_cover": current.get("cloud_cover", 50),
            "direct_radiation": current.get("direct_radiation", 0),
            "weather_code": current.get("weather_code", 0),
            "ok": True,
            "source": "Open-Meteo",
            "url": url,
        }
    except Exception as exc:
        print(f"Open-Meteo error: {exc}")
        data = {
            "cloud_cover": 50,
            "direct_radiation": 0,
            "weather_code": 0,
            "ok": False,
            "source": "Open-Meteo",
            "url": url,
        }

    _weather_cache["data"] = data
    _weather_cache["fetched_at"] = now
    return data


def weather_anomaly_check(power: float, weather: dict) -> tuple[bool, Optional[str]]:
    hour = datetime.datetime.now().hour
    radiation = weather.get("direct_radiation", 0) or 0
    cloud_cover = weather.get("cloud_cover", 50) or 50

    if (hour >= 20 or hour < 5) and power > 0.25:
        return True, f"Weather: {_format_power(power)} reported at night"
    if cloud_cover > 95 and radiation < 5 and power > 0.75:
        return True, f"Weather: {_format_power(power)} under very low radiation"

    return False, None


def _format_power(power: float) -> str:
    if power >= 1:
        return f"{power:.2f}W"
    return f"{power * 1000:.1f}mW"
