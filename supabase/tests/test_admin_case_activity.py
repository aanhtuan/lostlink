"""The dashboard counts intake and resolution on their Vietnam calendar dates."""

from datetime import UTC, datetime, time, timedelta
from zoneinfo import ZoneInfo

import psycopg
from test_workflow import DB, pytestmark, report, request, rpc, users

__all__ = ["users", "pytestmark"]


def test_case_activity_buckets_and_access(users):
    author, reporter, outsider, admin = users
    name = "admin_case_activity"
    args = {"p_days": 7}
    zone = ZoneInfo("Asia/Ho_Chi_Minh")
    today = datetime.now(zone).date()
    before = rpc(admin, name, args)
    assert [row["day"] for row in before] == [
        (today - timedelta(days=offset)).isoformat() for offset in range(6, -1, -1)
    ]
    for span in (14, 30):
        assert len(rpc(admin, name, {"p_days": span})) == span
    assert rpc(admin, name, {"p_days": 8}, ok=False).json()["code"] == "22023"
    assert rpc(outsider, name, args, ok=False).json()["code"] == "42501"
    anonymous = request("/rest/v1/rpc/" + name, method="POST", body=args)
    assert not anonymous.is_success

    case = rpc(reporter, "report_abuse", {
        "p_report_id": report(author),
        "p_reason": "Hồ sơ tổng hợp để kiểm tra thống kê quản trị.",
    })
    assert rpc(reporter, name, args, ok=False).json()["code"] == "42501"
    rpc(admin, "admin_action", {
        "p_action": "resolve_abuse",
        "p_target": case,
        "p_note": "Đã xem và lưu kết quả kiểm tra thống kê.",
    })

    intake = datetime.combine(today - timedelta(days=6), time(0, 1), zone)
    resolution = datetime.combine(today - timedelta(days=1), time(0, 1), zone)
    assert intake.astimezone(UTC).date() != intake.date()
    with psycopg.connect(DB) as db:
        db.execute(
            "update public.abuse_reports set created_at=%s,resolved_at=%s where id=%s",
            (intake, resolution, case),
        )
    after = rpc(admin, name, args)
    assert after == [
        {
            "day": row["day"],
            "received": row["received"] + (row["day"] == intake.date().isoformat()),
            "processed": row["processed"] + (row["day"] == resolution.date().isoformat()),
        }
        for row in before
    ]
