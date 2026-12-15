"""Isolated real PostGIS tests for route search and private pin ownership."""

import uuid
from datetime import UTC, datetime

import psycopg
from test_workflow import DB, pytestmark, request, rpc, users

__all__ = ["pytestmark", "users"]


def test_corridor_has_real_distances_and_separate_unpinned_matches(users):
    owner, reader, *_ = users
    word = "sạc dự phòng " + uuid.uuid4().hex[:10]
    day = datetime.now(UTC).date().isoformat()
    path = [
        {"lat": 16.047, "lng": 108.214},
        {"lat": 16.047, "lng": 108.210},
        {"lat": 16.043, "lng": 108.210},
    ]

    def posting(area, lat=None, lng=None, kind="FOUND"):
        return {
            "p_id": str(uuid.uuid4()),
            "p_kind": kind,
            "p_title": word,
            "p_description": "Nhặt được món đồ này ở một địa điểm công cộng.",
            "p_category": "electronics",
            "p_area": area,
            "p_occurred_at": day + "T03:00:00Z",
            "p_lat": lat,
            "p_lng": lng,
        }

    def save(*args):
        return rpc(owner, "save_report_with_found_pin", posting(*args))

    # ~60 m from the second leg, where area text does not mention the entered stops.
    near = save("Hẻm Nguyễn Hữu Thọ, Đà Nẵng", 16.045, 108.21056)
    expand_only = save("Đường bên cạnh, Đà Nẵng", 16.045, 108.212)
    kilometre_only = save("Đường song song, Đà Nẵng", 16.045, 108.205)
    two_kilometres_only = save("Đường khác, Đà Nẵng", 16.045, 108.197)
    save("Hải Châu, Đà Nẵng", 16.045, 108.186)
    no_pin = save("Hải Châu, Đà Nẵng")
    save("Hải Châu, Hà Nội")
    save("Hải Châu, Đà Nẵng", None, None, "LOST")
    hidden = save("Hải Châu, Đà Nẵng", 16.045, 108.21056)
    with psycopg.connect(DB, autocommit=True) as db:
        db.execute("update public.reports set hidden=true where id=%s", (hidden,))

    params = {"p_item": word, "p_path": path, "p_areas": ["Duy Tân, Hải Châu", "chợ"], "p_day": day}
    assert request("/rest/v1/rpc/journey_route_reports", method="POST", body=params).is_error

    def rows(**extra):
        results = rpc(reader, "journey_route_reports", {**params, **extra})
        assert all("lat" not in row and "distance" not in row for row in results)
        return {r["id"]: r["match_type"] for r in results}

    assert rows() == {near: "route", no_pin: "area"}
    assert rows(p_radius=300) == {near: "route", expand_only: "route", no_pin: "area"}
    assert rows(p_radius=1000) == {
        near: "route", expand_only: "route", kilometre_only: "route", no_pin: "area",
    }
    assert rows(p_radius=2000) == {
        near: "route", expand_only: "route", kilometre_only: "route",
        two_kilometres_only: "route", no_pin: "area",
    }
    assert rows(p_day="2000-01-01") == {}
    assert rows(p_preferred_from=day + "T13:00:00Z") == {near: "route", no_pin: "area"}
    assert rpc(reader, "my_found_pin", {"p_report_id": near}) == []
    assert rpc(owner, "my_found_pin", {"p_report_id": near}) == [{"lat": 16.045, "lng": 108.21056}]
    assert request("/rest/v1/report_found_pins?select=*", reader["token"]).is_error
    rpc(reader, "save_report_with_found_pin", {**posting("Hải Châu, Đà Nẵng"), "p_id": near}, ok=False)
    invalid = posting("Hải Châu, Đà Nẵng", 21.03, 105.8)
    rpc(owner, "save_report_with_found_pin", invalid, ok=False)
    rpc(reader, "journey_route_reports", {**params, "p_radius": 5000}, ok=False)
    rpc(reader, "journey_route_reports", {**params, "p_path": [{"lat": 0}, path[0]]}, ok=False)

    # Older clients changing location cannot leave behind the previous point.
    legacy = {k: v for k, v in posting("Thanh Khê, Đà Nẵng").items() if k not in ("p_lat", "p_lng")}
    rpc(owner, "save_report", {**legacy, "p_id": near})
    assert rpc(owner, "my_found_pin", {"p_report_id": near}) == []


def test_alternates_deduplicate_and_rank_without_filling_the_gap_between_routes(users):
    owner, reader, *_ = users
    word = "tai nghe " + uuid.uuid4().hex[:10]
    day = "2026-12-11"
    main = [{"lat": 16.055, "lng": 108.213}, {"lat": 16.058, "lng": 108.213}, {"lat": 16.062, "lng": 108.213}]
    alt = [main[0], {"lat": 16.055, "lng": 108.221}, {"lat": 16.062, "lng": 108.221}, main[-1]]
    alt_two = [main[0], {"lat": 16.055, "lng": 108.2215}, {"lat": 16.062, "lng": 108.2215}, main[-1]]

    def save(area, lat=None, lng=None, occurred_at=day + "T13:00:00Z"):
        return rpc(owner, "save_report_with_found_pin", {
            "p_id": str(uuid.uuid4()), "p_kind": "FOUND", "p_title": word,
            "p_description": "Nhặt được ở khu vực công cộng.", "p_category": "electronics",
            "p_area": area, "p_occurred_at": occurred_at, "p_lat": lat, "p_lng": lng,
        })

    shared = save("Hải Châu, Đà Nẵng", 16.055, 108.213)
    second = save("Xô Viết Nghệ Tĩnh, Đà Nẵng", 16.058, 108.221)
    expand = save("Gần tuyến khác, Đà Nẵng", 16.058, 108.2236)
    kilometre_only = save("Bên kia tuyến phụ, Đà Nẵng", 16.058, 108.228)
    two_kilometres_only = save("Ngoài 1 km, Đà Nẵng", 16.058, 108.233)
    outside = save("Ngoài 2 km, Đà Nẵng", 16.058, 108.243)
    save("Hải Châu, Đà Nẵng", 16.058, 108.217)  # Same area, but between the two lines.
    save("Xô Viết Nghệ Tĩnh, Đà Nẵng", 16.058, 108.221, "2026-12-12T13:00:00Z")
    no_pin = save("Hải Châu, Đà Nẵng")
    params = {"p_item": word, "p_path": main, "p_areas": ["Hải Châu"], "p_day": day}

    def matches(**extra):
        rows = rpc(reader, "journey_route_matches", {**params, **extra})
        assert all(not {"lat", "lng", "distance", "position"} & row.keys() for row in rows)
        return [(row["id"], row["match_type"]) for row in rows]

    assert matches() == [(shared, "route"), (no_pin, "area")]
    assert matches(p_alternates=[alt, alt_two]) == [(shared, "route"), (second, "alternate"), (no_pin, "area")]
    assert matches(p_alternates=[alt, alt_two], p_radius=300) == [
        (shared, "route"), (second, "alternate"), (expand, "alternate"), (no_pin, "area"),
    ]
    widened = matches(p_alternates=[alt, alt_two], p_radius=1000)
    assert widened.count((kilometre_only, "alternate")) == 1
    assert widened.count((second, "route")) == 1
    assert outside not in {report for report, _ in widened}
    assert two_kilometres_only not in {report for report, _ in widened}
    assert (no_pin, "area") in widened
    widest = matches(p_alternates=[alt, alt_two], p_radius=2000)
    assert widest.count((two_kilometres_only, "alternate")) == 1
    assert outside not in {report for report, _ in widest}
    switched = matches(p_path=alt, p_alternates=[main])
    # Both pins lie on the chosen route, so the report IDs can break the tie.
    assert set(switched[:2]) == {(shared, "route"), (second, "route")}
    assert switched[2:] == [(no_pin, "area")]
    for invalid in ({}, [main, alt, alt_two], [["bad", "points"]]):
        rpc(reader, "journey_route_matches", {**params, "p_alternates": invalid}, ok=False)
    assert request("/rest/v1/rpc/journey_route_matches", method="POST", body=params).is_error
