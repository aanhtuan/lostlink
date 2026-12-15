"""Readable reports expose a chosen name without opening access to profiles."""

import uuid

import psycopg
from test_workflow import DB, SERVICE, pytestmark, read, report, request, rpc, users

__all__ = ["pytestmark", "users"]


def test_report_author_visibility_and_contact_privacy(users):
    owner, reader, _, admin = users
    params = {"p_report_id": report(owner)}
    other_id = report(owner)
    fn = "report_author_name"
    batches = "report_author_names"
    batch_params = {"p_report_ids": [params["p_report_id"], other_id, other_id]}

    assert rpc(reader, fn, params) == "owner"
    assert {
        (row["report_id"], row["display_name"])
        for row in rpc(reader, batches, batch_params)
    } == {(params["p_report_id"], "owner"), (other_id, "owner")}
    assert read(reader, "profiles", f"&id=eq.{owner['id']}") == []
    assert request(f"/rest/v1/rpc/{fn}", method="POST", body=params).is_error
    assert request(f"/rest/v1/rpc/{batches}", method="POST", body=batch_params).is_error

    rpc(admin, "admin_action", {
        "p_action": "hide",
        "p_target": params["p_report_id"],
        "p_note": "Ẩn tin mẫu để kiểm tra quyền xem tên người đăng.",
    })
    assert rpc(reader, fn, params) is None
    assert rpc(owner, fn, params) == "owner"
    assert rpc(reader, batches, batch_params) == [
        {"report_id": other_id, "display_name": "owner"},
    ]

    for kind, metadata in [
        ("unnamed", {}),
        ("contact", {"display_name": "0000 000 000"}),
        ("email", {"display_name": "private@example.test"}),
    ]:
        login = {
            "email": f"lostlink-test-{kind}-{uuid.uuid4().hex[:10]}@example.test",
            "password": uuid.uuid4().hex,
        }
        created = request(
            "/auth/v1/admin/users", SERVICE, "POST",
            {**login, "email_confirm": True, "user_metadata": metadata},
        )
        assert created.is_success
        session = request("/auth/v1/token?grant_type=password", method="POST", body=login)
        assert session.is_success
        post = report({"token": session.json()["access_token"]})
        assert rpc(reader, fn, {"p_report_id": post}) is None
        assert rpc(reader, batches, {"p_report_ids": [post]}) == [
            {"report_id": post, "display_name": None},
        ]

    with psycopg.connect(DB, autocommit=True) as db:
        db.execute("update public.profiles set suspended = true where id = %s", (reader["id"],))
    assert rpc(reader, fn, {"p_report_id": report(owner)}) is None
    assert rpc(reader, batches, batch_params) == []
