"""Check real PostGIS matching around a single landmark on disposable Supabase."""

import uuid

import psycopg
from test_workflow import DB, pytestmark, request, rpc, users

__all__ = ["pytestmark", "users"]


def test_landmark_search_uses_distance_even_when_street_names_differ(users):
    owner, reader, *_ = users
    word = "tai nghe " + uuid.uuid4().hex[:10]
    day = "2026-12-14"

    def save(area, lng=None, *, kind="FOUND", title=word):
        return rpc(owner, "save_report_with_found_pin", {
            "p_id": str(uuid.uuid4()),
            "p_kind": kind,
            "p_title": title,
            "p_description": "Nhặt được ở một địa điểm công cộng.",
            "p_category": "electronics",
            "p_area": area,
            "p_occurred_at": day + "T04:00:00Z",
            "p_lat": 16.06 if lng is not None else None,
            "p_lng": lng,
        })

    close = save("Trần Hưng Đạo, Đà Nẵng", 108.2220)
    nearer = save("Đầu hẻm An Hải, Đà Nẵng", 108.2210)
    expand_only = save("Đường bên cạnh, Đà Nẵng", 108.2240)
    kilometre_only = save("Phía bên kia cầu, Đà Nẵng", 108.2270)
    two_kilometres_only = save("Đường khác, Đà Nẵng", 108.2310)
    save("Cầu Rồng, Đà Nẵng", 108.2410)  # Same name, beyond 2 km.
    unpinned = save("Bãi xe Cầu Rồng, Đà Nẵng")
    save("Hải Châu, Đà Nẵng")
    save("Cầu Rồng, Hà Nội")
    save("Cầu Rồng, Đà Nẵng", kind="LOST")
    save("Cầu Rồng, Đà Nẵng", 108.2210, title="Ô xanh")
    hidden = save("Cầu Rồng, Đà Nẵng", 108.2210)
    with psycopg.connect(DB, autocommit=True) as db:
        db.execute("update public.reports set hidden=true where id=%s", (hidden,))

    name = "journey_landmark_reports"
    params = {"p_item": word, "p_lat": 16.06, "p_lng": 108.22, "p_area_hint": "Cầu Rồng"}

    def matched(**overrides):
        rows = rpc(reader, name, {**params, **overrides})
        assert all(not {"lat", "lng", "distance", "position"} & row.keys() for row in rows)
        return [(row["id"], row["match_type"]) for row in rows]

    assert matched() == [(nearer, "nearby"), (close, "nearby"), (unpinned, "area")]
    assert matched(p_radius=500) == [
        (nearer, "nearby"), (close, "nearby"), (expand_only, "nearby"), (unpinned, "area"),
    ]
    assert matched(p_radius=1000) == [
        (nearer, "nearby"), (close, "nearby"), (expand_only, "nearby"),
        (kilometre_only, "nearby"), (unpinned, "area"),
    ]
    assert matched(p_radius=2000) == [
        (nearer, "nearby"), (close, "nearby"), (expand_only, "nearby"),
        (kilometre_only, "nearby"), (two_kilometres_only, "nearby"), (unpinned, "area"),
    ]
    assert matched(p_area_hint=None) == [(nearer, "nearby"), (close, "nearby")]
    assert matched(p_area_hint="Đà Nẵng") == [(nearer, "nearby"), (close, "nearby")]
    assert matched(p_from="2026-12-15T00:00:00Z") == []
    for invalid in ({"p_radius": 999}, {"p_radius": None}, {"p_lat": 21}, {"p_lng": None}):
        rpc(reader, name, {**params, **invalid}, ok=False)
    assert request(f"/rest/v1/rpc/{name}", method="POST", body=params).is_error
