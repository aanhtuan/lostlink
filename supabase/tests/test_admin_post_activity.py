"""Daily post counts include hidden posts, split by type, on the Vietnam calendar."""

from datetime import UTC, datetime, time, timedelta
from zoneinfo import ZoneInfo

import psycopg
from test_workflow import DB, pytestmark, report, request, rpc, users

__all__ = ["users", "pytestmark"]


def test_post_activity_buckets_and_access(users):
    author, _, outsider, admin = users
    name = "admin_post_activity"
    args = {"p_days": 7}
    zone = ZoneInfo("Asia/Ho_Chi_Minh")
    today = datetime.now(zone).date()
    calendar = [(today - timedelta(days=offset)).isoformat() for offset in range(6, -1, -1)]
    before = rpc(admin, name, args)
    assert [row["day"] for row in before] == calendar

    assert rpc(admin, name, {"p_days": 8}, ok=False).json()["code"] == "22023"
    assert rpc(outsider, name, args, ok=False).json()["code"] == "42501"
    assert not request("/rest/v1/rpc/" + name, method="POST", body=args).is_success

    lost = report(author, "LOST")
    found = report(author, "FOUND")
    older = report(author, "LOST")
    assert rpc(author, name, args, ok=False).json()["code"] == "42501"
    rpc(admin, "admin_action", {
        "p_action": "hide",
        "p_target": found,
        "p_note": "Tin ẩn đang được dùng để kiểm tra số lượng tin mới.",
    })
    first_day = datetime.combine(today - timedelta(days=6), time(0, 1), zone)
    yesterday = datetime.combine(today - timedelta(days=1), time(0, 1), zone)
    before_range = first_day - timedelta(minutes=2)
    assert first_day.astimezone(UTC).date() != first_day.date()
    with psycopg.connect(DB) as db:
        for post, created in ((lost, first_day), (found, yesterday), (older, before_range)):
            db.execute("update public.reports set created_at=%s where id=%s", (created, post))

    after = rpc(admin, name, args)
    assert after == [
        {
            "day": row["day"],
            "lost": row["lost"] + (row["day"] == first_day.date().isoformat()),
            "found": row["found"] + (row["day"] == yesterday.date().isoformat()),
        }
        for row in before
    ]
    for span in (14, 30):
        expanded = rpc(admin, name, {"p_days": span})
        assert len(expanded) == span
        assert expanded[-7:] == after
        assert next(row for row in expanded if row["day"] == before_range.date().isoformat())["lost"] >= 1
