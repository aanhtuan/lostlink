"""Journey search reads only open visible found reports in the requested area and window."""

import uuid
from datetime import UTC, datetime, timedelta

import psycopg
from test_workflow import DB, pytestmark, request, rpc, users

__all__ = ["pytestmark", "users"]


def test_journey_filters_without_embeddings(users):
    owner, reader, *_ = users
    now = datetime.now(UTC)
    token = "tai nghe " + uuid.uuid4().hex[:10]

    def save(area, minutes, kind="FOUND", title=None):
        return rpc(
            owner,
            "save_report",
            {
                "p_id": str(uuid.uuid4()),
                "p_kind": kind,
                "p_title": title or token,
                "p_description": "Đồ được nhặt thử nghiệm ở khu vực công cộng.",
                "p_category": "electronics",
                "p_area": area,
                "p_occurred_at": (now + timedelta(minutes=minutes)).isoformat(),
            },
        )

    cafe = save("Quán cà phê Duy Tân", -40)
    school = save("Trường VKU", -20)
    save("Duy Tân", -200)
    save("Duy Tân", -30, "LOST")
    save("Duy Tân " + token, -25, title="Ví màu xanh")
    hidden = save("Duy Tân", -10)
    archived = save("Duy Tân", -5)
    with psycopg.connect(DB, autocommit=True) as db:
        db.execute("update public.reports set hidden=true where id=%s", (hidden,))
        db.execute(
            "update public.reports set status='archived' where id=%s", (archived,)
        )

    args = {
        "p_item": token,
        "p_from": (now - timedelta(hours=1)).isoformat(),
        "p_until": now.isoformat(),
    }

    def rows(area):
        return {
            r["id"]
            for r in rpc(reader, "journey_found_reports", {**args, "p_area": area})
        }

    assert rows("duy tân") == {cafe}
    assert rows("Trường") == {school}
    assert rows(None) == {cafe, school}
    assert rows("%") == set()
    assert request(
        "/rest/v1/rpc/journey_found_reports", method="POST", body=args
    ).is_error
