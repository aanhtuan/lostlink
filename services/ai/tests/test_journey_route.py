from types import SimpleNamespace

import httpx
from fastapi.testclient import TestClient
from lostlink_ai import journey_route
from lostlink_ai.auth import Identity, identity
from lostlink_ai.main import app


def encoded_polyline(path):
    previous = [0, 0]
    result = []
    for point in path:
        for index, coordinate in enumerate(point):
            current = round(coordinate * 1_000_000)
            delta = current - previous[index]
            previous[index] = current
            value = ~(delta << 1) if delta < 0 else delta << 1
            while value >= 32:
                result.append(chr((value & 31 | 32) + 63))
                value >>= 5
            result.append(chr(value + 63))
    return "".join(result)


def test_routes_geocode_public_stops_and_send_only_points_to_valhalla(monkeypatch):
    request = {"stops": ["Đường Duy Tân", "16.043, 108.210"], "mode": "TWO_WHEEL"}
    points = [(16.047, 108.214), (16.047, 108.210), (16.043, 108.210)]
    cfg = SimpleNamespace(journey_geocoder_url="https://test.example/geocoder", journey_router_url="https://test.example/route")
    response = {"trip": {"summary": {"length": 0.8}, "legs": [{"shape": encoded_polyline(points)}]}}
    calls = []

    class Provider:
        def __init__(self, **kwargs):
            assert "LostLink" in kwargs["headers"]["User-Agent"]

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            pass

        async def get(self, url, *, params):
            assert url == cfg.journey_geocoder_url
            assert params["q"] == "Đường Duy Tân"
            assert params["bbox"]
            calls.append("geocoded")
            return httpx.Response(200, json={"features": [
                {"geometry": {"coordinates": [105.8, 21.0]}, "properties": {"countrycode": "VN"}},
                {"geometry": {"coordinates": [points[0][1], points[0][0]]}, "properties": {"countrycode": "VN"}},
            ]}, request=httpx.Request("GET", url))

        async def post(self, url, *, json):
            assert url == cfg.journey_router_url
            assert json["locations"] == [
                {"lat": points[0][0], "lon": points[0][1], "type": "break"},
                {"lat": points[2][0], "lon": points[2][1], "type": "break"},
            ]
            assert "story" not in json and "item" not in json and "stops" not in json
            calls.append(json)
            return httpx.Response(200, json=response, request=httpx.Request("POST", url))

    async def no_wait():
        pass

    monkeypatch.setattr(journey_route, "settings", lambda: SimpleNamespace(journey_geocoder_url="", journey_router_url=""))
    monkeypatch.setattr(journey_route, "geocoded", journey_route.OrderedDict())
    monkeypatch.setattr(journey_route.geocoder_limit, "pace", no_wait)
    monkeypatch.setattr(journey_route.router_limit, "pace", no_wait)
    with TestClient(app) as client:
        assert client.post("/journey/route", json=request).status_code == 401
        app.dependency_overrides[identity] = lambda: Identity("user", "token")
        try:
            assert client.post("/journey/route", json=request).status_code == 503
            monkeypatch.setattr(journey_route, "settings", lambda: cfg)
            monkeypatch.setattr(journey_route.httpx, "AsyncClient", Provider)
            result = client.post("/journey/route", json=request)
            assert result.status_code == 200
            assert result.json()["routes"][0]["path"] == [{"lat": lat, "lng": lng} for lat, lng in points]
            assert calls[-1]["costing"] == "motor_scooter" and calls[-1]["alternates"] == 2
            outside = {"stops": ["21.03, 105.8", "16.043, 108.210"]}
            assert client.post("/journey/route", json=outside).status_code == 422
            assert client.post("/journey/route", json=request).status_code == 200
            assert calls.count("geocoded") == 1
        finally:
            app.dependency_overrides.pop(identity, None)


def test_waypoints_join_real_legs_without_inventing_a_connector():
    a, b, c, d = (16.045, 108.214), (16.045, 108.211), (16.043, 108.210), (16.044, 108.210)
    first = {"shape": encoded_polyline([a, b])}
    last = {"shape": encoded_polyline([b, c])}
    broken = {"shape": encoded_polyline([d, c])}
    trip = {"summary": {"length": 0.9}, "legs": [first, last]}
    stops = [{"lat": lat, "lng": lng} for lat, lng in (a, b, c)]
    assert journey_route.route_options({"trip": trip}, stops)[0]["path"] == stops
    assert journey_route.route_options({"trip": {**trip, "legs": [first, broken]}}, stops) == []


def test_routes_keep_distinct_reasonable_alternates_and_exclude_large_detours():
    start, finish = (16.047, 108.214), (16.043, 108.210)
    stops = [{"lat": lat, "lng": lng} for lat, lng in (start, finish)]

    def trip(via, kilometres):
        return {"summary": {"length": kilometres}, "legs": [{"shape": encoded_polyline([start, via, finish])}]}

    primary = trip((16.047, 108.210), 1)
    comparable = trip((16.043, 108.214), 1.4)
    detour = trip((16.018, 108.211), 6)

    def routes(a, b):
        return journey_route.route_options({"trip": primary, "alternates": [{"trip": a}, {"trip": b}]}, stops)

    assert [r["distance_m"] for r in routes(primary, comparable)] == [1000, 1400]
    assert [r["distance_m"] for r in routes(comparable, detour)] == [1000, 1400]
    assert [r["distance_m"] for r in journey_route.route_options({"trip": primary, "alternates": None}, stops)] == [1000]


def test_landmark_accepts_one_public_place_or_coordinates(monkeypatch):
    calls = []
    point = {"lat": 16.0601, "lng": 108.2285}

    async def lookup(client, url, query):
        calls.append(query)
        return {"point": point, "label": "Cầu Rồng, Đà Nẵng"} if query == "Cầu Rồng, Đà Nẵng" else None

    monkeypatch.setattr(journey_route, "settings", lambda: SimpleNamespace(
        journey_geocoder_url="https://test.example/geocoder",
    ))
    monkeypatch.setattr(journey_route, "lookup_place", lookup)
    client = TestClient(app)
    endpoint = "/journey/landmark"
    assert client.post(endpoint, json={"landmark": "Cầu Rồng"}).status_code == 401
    app.dependency_overrides[identity] = lambda: Identity("user", "token")
    try:
        response = client.post(endpoint, json={"landmark": "gần Cầu Rồng, Đà Nẵng"})
        assert response.status_code == 200
        assert response.json() == {"point": point, "label": "Cầu Rồng, Đà Nẵng", "area_hint": "Cầu Rồng"}
        coords = client.post(endpoint, json={"landmark": "16.0601, 108.2285"})
        assert coords.json() == {"point": point, "label": "16.0601, 108.2285", "area_hint": None}
        assert client.post(endpoint, json={"landmark": "21.03, 105.8"}).status_code == 422
        assert client.post(endpoint, json={"landmark": "Cầu Rồng test@example.test"}).status_code == 422
        assert client.post(endpoint, json={"landmark": "địa điểm không có"}).status_code == 422
        assert calls == ["Cầu Rồng, Đà Nẵng", "địa điểm không có"]
    finally:
        app.dependency_overrides.pop(identity, None)
