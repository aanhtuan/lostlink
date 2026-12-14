"""Resolve public stops with Photon and request road geometry from Valhalla."""

import asyncio
import math
import re
import threading
import time
from collections import OrderedDict
from typing import Literal

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, StringConstraints
from typing_extensions import Annotated

from .auth import Identity, identity
from .config import settings
from .journey import clean_story

router = APIRouter()
Stop = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=100)]
COSTING = {"DRIVE": "auto", "TWO_WHEEL": "motor_scooter", "WALK": "pedestrian"}
DA_NANG_BOUNDS = (107.90, 15.80, 108.45, 16.25)
USER_AGENT = "LostLink journey MVP (+https://github.com/aanhtuan/lostlink)"
MAX_POINTS = 4000
MAX_ALTERNATES = 2


class RouteRequest(BaseModel):
    stops: list[Stop] = Field(min_length=2, max_length=3)
    mode: Literal["DRIVE", "TWO_WHEEL", "WALK"] = "DRIVE"


class LandmarkRequest(BaseModel):
    landmark: Stop


class PublicProvider:
    """Reserve starts at least one second apart in the single API worker."""

    def __init__(self):
        self.lock = threading.Lock()
        self.next_slot = 0.0

    async def pace(self):
        with self.lock:
            now = time.monotonic()
            start = max(now, self.next_slot)
            wait = start - now
            if wait > 4:
                raise HTTPException(503, "Dịch vụ bản đồ đang bận. Vui lòng thử lại sau.")
            self.next_slot = start + 1.05
        if wait:
            await asyncio.sleep(wait)


geocoder_limit = PublicProvider()
router_limit = PublicProvider()
# Only public waypoint lookups; short-lived and bounded, with no user or journey records.
geocoded: OrderedDict[tuple[str, str], tuple[float, dict | None]] = OrderedDict()


def in_da_nang(point):
    west, south, east, north = DA_NANG_BOUNDS
    return south <= point["lat"] <= north and west <= point["lng"] <= east


def decode_polyline(encoded: str, precision=1_000_000):
    if not isinstance(encoded, str) or not 4 <= len(encoded) <= 48_000:
        raise ValueError("Invalid polyline")
    pos, points, coordinates = 0, [], [0, 0]
    while pos < len(encoded):
        for axis in range(2):
            shift, value = 0, 0
            while True:
                if pos >= len(encoded) or shift > 30:
                    raise ValueError("Invalid polyline")
                digit = ord(encoded[pos]) - 63
                pos += 1
                if not 0 <= digit < 64:
                    raise ValueError("Invalid polyline")
                value |= (digit & 31) << shift
                if digit < 32:
                    break
                shift += 5
            coordinates[axis] += ~(value >> 1) if value & 1 else value >> 1
        point = {"lat": coordinates[0] / precision, "lng": coordinates[1] / precision}
        if not in_da_nang(point) or len(points) >= MAX_POINTS:
            raise ValueError("Route outside service area or too detailed")
        if not points or point != points[-1]:
            points.append(point)
    if len(points) < 2:
        raise ValueError("Not enough points")
    return points


def point_from_text(query: str):
    match = re.fullmatch(r"\s*(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*", query)
    if not match:
        return None
    point = {"lat": float(match[1]), "lng": float(match[2])}
    if not in_da_nang(point):
        raise HTTPException(422, "Tọa độ của điểm phải nằm trong khu vực tìm kiếm ở Đà Nẵng.")
    return point


async def lookup_place(client: httpx.AsyncClient, url: str, query: str):
    identifier = (url, " ".join(query.casefold().split()))

    def cached():
        found = geocoded.get(identifier)
        if found and found[0] > time.monotonic():
            geocoded.move_to_end(identifier)
            return found
        return None

    value = cached()
    if value is not None:
        return value[1]
    await geocoder_limit.pace()
    value = cached()
    if value is not None:
        return value[1]
    response = await client.get(url, params={
        "q": query,
        "limit": 5,
        "bbox": ",".join(map(str, DA_NANG_BOUNDS)),
        "lat": 16.0544,
        "lon": 108.2022,
        "lang": "default",
    })
    response.raise_for_status()
    place = None
    for feature in response.json()["features"]:
        try:
            properties = feature["properties"]
            if properties.get("countrycode", "").upper() != "VN" or properties.get("type") in {
                "country", "state", "county", "district", "city", "locality",
            }:
                continue
            lng, lat = feature["geometry"]["coordinates"][:2]
            proposed = {"lat": float(lat), "lng": float(lng)}
            if in_da_nang(proposed):
                labels = [
                    properties.get("name") or properties.get("street"),
                    properties.get("district"),
                    properties.get("city"),
                ]
                parts = {part.strip().casefold(): part.strip() for part in labels if isinstance(part, str) and part.strip()}
                place = {"point": proposed, "label": ", ".join(parts.values()) or query}
                break
        except (AttributeError, KeyError, TypeError, ValueError):
            continue
    geocoded[identifier] = (time.monotonic() + (1800 if place else 120), place)
    if len(geocoded) > 256:
        geocoded.popitem(last=False)
    return place


async def geocode(client: httpx.AsyncClient, url: str, query: str):
    if point := point_from_text(query):
        return point
    place = await lookup_place(client, url, query)
    return place["point"] if place else None


@router.post("/journey/landmark")
async def journey_landmark(payload: LandmarkRequest, who: Identity = Depends(identity)):
    query = re.sub(r"^(?:khu vực gần|khu vực quanh|gần|quanh)\s+", "", payload.landmark, flags=re.I).strip()
    if point := point_from_text(query):
        return {"point": point, "label": query, "area_hint": None}
    if "[ẩn]" in clean_story(query):
        raise HTTPException(422, "Hãy nhập tên địa điểm công cộng, không nhập thông tin liên hệ.")
    if len(query) < 2:
        raise HTTPException(422, "Hãy nhập tên mốc cụ thể hoặc dán tọa độ.")
    cfg = settings()
    if not cfg.journey_geocoder_url:
        raise HTTPException(503, "Không tra được tên mốc lúc này. Bạn vẫn có thể dán tọa độ.")
    try:
        async with httpx.AsyncClient(timeout=7, headers={"User-Agent": USER_AGENT}) as client:
            place = await lookup_place(client, cfg.journey_geocoder_url, query)
    except (httpx.HTTPError, KeyError, TypeError, ValueError, AttributeError):
        raise HTTPException(502, "Bản đồ tạm thời không phản hồi. Bạn có thể dán tọa độ hoặc tìm theo khu vực.") from None
    if not place:
        raise HTTPException(422, "Không tìm thấy mốc tại Đà Nẵng. Hãy nhập tên cụ thể hơn hoặc dán tọa độ.")
    return {**place, "area_hint": re.split(r"[,;]", query, maxsplit=1)[0].strip() or None}


def route_options(result: dict, points: list[dict]):
    alternatives = result.get("alternates")
    trips = [result.get("trip")]
    if isinstance(alternatives, list):
        trips.extend(alt.get("trip") for alt in alternatives[:MAX_ALTERNATES] if isinstance(alt, dict))
    routes = []
    reference_distance = None
    for trip in trips:
        try:
            distance = float(trip["summary"]["length"]) * 1000
            if not math.isfinite(distance) or not 10 <= distance <= 100_000:
                continue
            legs = trip["legs"]
            if len(legs) != len(points) - 1:
                continue
            shapes = [decode_polyline(leg["shape"]) for leg in legs]
            path = shapes[0].copy()
            for shape in shapes[1:]:
                if shape[0] != path[-1]:
                    raise ValueError("Route legs don't connect")
                path.extend(shape[1:])
            if len(path) > MAX_POINTS:
                continue
        except (KeyError, IndexError, TypeError, ValueError):
            continue
        if reference_distance is None:
            reference_distance = distance
        elif distance > reference_distance + max(750, reference_distance * 0.5):
            continue
        if all(path != route["path"] for route in routes):
            routes.append({
                "path": path,
                "distance_m": round(distance),
                "stops": [points[0], *points[1:]],
            })
    return routes


@router.post("/journey/route")
async def journey_route(payload: RouteRequest, who: Identity = Depends(identity)):
    cfg = settings()
    if not cfg.journey_geocoder_url or not cfg.journey_router_url:
        raise HTTPException(503, "Bản đồ chưa được cấu hình. Bạn vẫn có thể tìm theo khu vực.")
    if len({stop.casefold() for stop in payload.stops}) != len(payload.stops):
        raise HTTPException(422, "Nhập các điểm khác nhau theo thứ tự đã đi.")
    if any("[ẩn]" in clean_story(stop) for stop in payload.stops if not point_from_text(stop)):
        raise HTTPException(422, "Hãy nhập tên địa điểm công cộng, không nhập thông tin liên hệ.")
    try:
        async with httpx.AsyncClient(
            timeout=7, headers={"User-Agent": USER_AGENT},
        ) as client:
            points = []
            for i, stop in enumerate(payload.stops, start=1):
                point = await geocode(client, cfg.journey_geocoder_url, stop)
                if not point:
                    raise HTTPException(422, f"Không tìm thấy điểm {i}. Hãy nhập tên địa danh cụ thể hơn hoặc dán tọa độ.")
                points.append(point)
            if len({(point["lat"], point["lng"]) for point in points}) != len(points):
                raise HTTPException(422, "Có hai điểm trùng nhau trên bản đồ. Hãy chọn các điểm khác nhau.")
            await router_limit.pace()
            response = await client.post(cfg.journey_router_url, json={
                "locations": [{"lat": p["lat"], "lon": p["lng"], "type": "break"} for p in points],
                "costing": COSTING[payload.mode],
                "units": "kilometers",
                "shape_format": "polyline6",
                # Valhalla provides alternate routes only for two stops.
                "alternates": MAX_ALTERNATES if len(points) == 2 else 0,
                "directions_type": "none",
            })
            if response.status_code in (400, 404):
                raise HTTPException(422, "Không có tuyến phù hợp. Hãy kiểm tra các điểm và phương tiện.")
            response.raise_for_status()
            routes = route_options(response.json(), points)
    except (httpx.HTTPError, KeyError, TypeError, ValueError, AttributeError):
        raise HTTPException(502, "Dịch vụ bản đồ tạm thời không phản hồi. Bạn vẫn có thể tìm theo khu vực.") from None
    if not routes:
        raise HTTPException(422, "Không tìm được tuyến trong khu vực tìm kiếm tại Đà Nẵng.")
    return {"routes": routes}
