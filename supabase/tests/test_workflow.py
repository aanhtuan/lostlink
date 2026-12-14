"""Integration against real local Supabase Auth/PostgREST/Storage and PostgreSQL RLS.
Creates unique synthetic accounts. Never target another project or production.
"""

import concurrent.futures
import io
import os
import secrets
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx
import psycopg
import pytest
from dotenv import dotenv_values
from PIL import Image


class FixtureIdentity(dict):
    def __repr__(self):
        return f"FixtureIdentity(id={self.get('id')})"


ROOT = Path(__file__).resolve().parents[2]
CFG = dotenv_values(os.getenv("LOSTLINK_TEST_ENV", str(ROOT / "services/ai/.env")))
URL = CFG.get("SUPABASE_URL", "http://127.0.0.1:56321")
API = CFG.get("API_URL", "http://127.0.0.1:8008")
assert API in ("http://127.0.0.1:8008", "http://127.0.0.1:8096")
KEY = CFG.get("SUPABASE_ANON_KEY", "")
SERVICE = CFG.get("SUPABASE_SERVICE_ROLE_KEY", "")
DB = CFG.get("DATABASE_URL", "postgresql://postgres:postgres@127.0.0.1:56322/postgres")
pytestmark = pytest.mark.skipif(
    os.getenv("RUN_LOSTLINK_INTEGRATION") != "1",
    reason="Explicit isolated local integration only",
)


def request(path, token=None, method="GET", body=None):
    return httpx.request(
        method,
        URL + path,
        headers={"apikey": KEY, "Authorization": f"Bearer {token or KEY}"},
        json=body,
        timeout=30,
    )


def rpc(user, name, args=None, ok=True):
    args = args or {}
    response = request("/rest/v1/rpc/" + name, user["token"], "POST", args)
    if ok:
        assert response.is_success, (name, response.text)
        return response.json() if response.content else None
    assert not response.is_success, (name, "unexpected success")
    return response


def read(user, table, query=""):
    response = request("/rest/v1/" + table + "?select=*" + query, user["token"])
    assert response.is_success, response.text
    return response.json()


@pytest.fixture(scope="module")
def users():
    assert URL in ("http://127.0.0.1:56321", "http://localhost:56321", "http://127.0.0.1:57321", "http://127.0.0.1:59321"), (
        "Refuse non-LostLink local URL"
    )
    output = []
    for name in ("owner", "claimant", "outsider", "admin"):
        password = secrets.token_urlsafe(18)
        email = f"lostlink-test-{name}-{uuid.uuid4().hex[:10]}@example.test"
        created = httpx.post(
            URL + "/auth/v1/admin/users",
            headers={"apikey": SERVICE, "Authorization": f"Bearer {SERVICE}"},
            json={
                "email": email,
                "password": password,
                "email_confirm": True,
                "user_metadata": {"display_name": name},
            },
            timeout=20,
        )
        assert created.is_success, created.text
        logged = request(
            "/auth/v1/token?grant_type=password",
            method="POST",
            body={"email": email, "password": password},
        )
        assert logged.is_success, logged.text
        output.append(FixtureIdentity({"id": created.json()["id"], "token": logged.json()["access_token"]}))
    with psycopg.connect(DB, autocommit=True) as db:
        db.execute("insert into public.admins(user_id) values(%s)", (output[3]["id"],))
    return output


def report(user, kind="FOUND"):
    return rpc(
        user,
        "save_report",
        {
            "p_id": str(uuid.uuid4()),
            "p_kind": kind,
            "p_title": "Ví màu nâu thử nghiệm",
            "p_description": "Ví màu nâu được tìm thấy tại khu vực công cộng.",
            "p_category": "bags",
            "p_area": "TP.HCM",
            "p_occurred_at": datetime.now(UTC).isoformat(),
        },
    )


def claim(user, report_id, lost_id=None):
    args = {
        "p_report_id": report_id,
        "p_evidence": "Đặc điểm bí mật chỉ chủ sở hữu biết.",
        "p_lost_report_id": lost_id,
        "p_request_id": str(uuid.uuid4()),
    }
    result = rpc(user, "submit_claim", args)
    assert rpc(user, "submit_claim", args) == result
    return result


def approved(users):
    owner, claimant, *_ = users
    found = report(owner)
    lost = report(claimant, "LOST")
    c = claim(claimant, found, lost)
    rpc(owner, "decide_claim", {"p_claim_id": c, "p_approve": True})
    return found, lost, c


def meeting(users, c):
    owner, claimant, *_ = users
    m = rpc(
        owner,
        "propose_meeting",
        {
            "p_claim_id": c,
            "p_place": "Quầy lễ tân trường học",
            "p_scheduled_at": (datetime.now(UTC) + timedelta(days=1)).isoformat(),
        },
    )
    rpc(claimant, "answer_meeting", {"p_meeting_id": m, "p_accept": True})
    return m


def test_anonymous_and_direct_writes_denied(users):
    owner = users[0]
    assert not request("/rest/v1/reports?select=*").is_success
    assert not request("/rest/v1/profiles", owner["token"], "PATCH", {"suspended": False}).is_success
    assert not request("/rest/v1/admins", owner["token"], "POST", {"user_id": owner["id"]}).is_success
    rpc(
        owner,
        "admin_action",
        {
            "p_action": "hide",
            "p_target": str(uuid.uuid4()),
            "p_note": "unauthorized test",
        },
        ok=False,
    )
    # Internal security definer helpers are not callable by an authenticated user.
    rpc(owner, "notify", {"p_recipient": owner["id"], "p_title": "spoof"}, ok=False)
    rpc(owner, "lease_ai_job", {}, ok=False)


def test_private_evidence_and_chat(users):
    owner, a, b, admin = users
    found = report(owner)
    c = claim(a, found)
    assert len(read(owner, "claim_evidence", f"&claim_id=eq.{c}")) == 1
    assert len(read(a, "claim_evidence", f"&claim_id=eq.{c}")) == 1
    assert read(b, "claim_evidence", f"&claim_id=eq.{c}") == []
    assert read(admin, "claim_evidence", f"&claim_id=eq.{c}") == []
    assert read(b, "claims", f"&id=eq.{c}") == []
    rpc(
        a,
        "send_message",
        {"p_claim_id": c, "p_body": "Tin nhắn thử", "p_request_id": str(uuid.uuid4())},
        ok=False,
    )
    rpc(owner, "decide_claim", {"p_claim_id": c, "p_approve": True})
    args = {
        "p_claim_id": c,
        "p_body": "Hẹn bạn tại nơi công cộng",
        "p_request_id": str(uuid.uuid4()),
    }
    msg = rpc(a, "send_message", args)
    assert rpc(a, "send_message", args) == msg
    rpc(b, "send_message", dict(args, p_request_id=str(uuid.uuid4())), ok=False)
    assert read(b, "messages", f"&claim_id=eq.{c}") == []
    assert len(read(owner, "messages", f"&claim_id=eq.{c}")) == 1
    assert read(b, "notifications", f"&recipient=eq.{owner['id']}") == []


def test_admin_directory_labels_membership_without_exposing_it_to_users(users):
    owner, _, _, admin = users
    ids = f"id=in.({owner['id']},{admin['id']})"
    query = f"/rest/v1/profiles?select=id,membership:admins(user_id)&{ids}"
    visible = request(query, admin["token"])
    assert visible.is_success
    assert {row["id"]: row["membership"] for row in visible.json()} == {
        owner["id"]: None,
        admin["id"]: {"user_id": admin["id"]},
    }
    assert request(query + "&membership=not.is.null", admin["token"]).json() == [
        {"id": admin["id"], "membership": {"user_id": admin["id"]}},
    ]
    assert request(query + "&membership=is.null", admin["token"]).json() == [
        {"id": owner["id"], "membership": None},
    ]
    assert request(query, owner["token"]).json() == [{"id": owner["id"], "membership": None}]
    assert read(owner, "admins") == []


def test_concurrent_approvals(users):
    owner, a, b, _ = users
    found = report(owner)
    ca, cb = claim(a, found), claim(b, found)

    def approve(c):
        return request(
            "/rest/v1/rpc/decide_claim",
            owner["token"],
            "POST",
            {"p_claim_id": c, "p_approve": True},
        ).is_success

    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        results = list(pool.map(approve, [ca, cb]))
    assert sum(results) == 1
    assert sum(c["status"] == "approved" for c in read(owner, "claims", f"&report_id=eq.{found}")) == 1


def test_claim_participant_names_are_private(users):
    owner, claimant, outsider, admin = users
    found = report(owner)
    c = claim(claimant, found)
    expected = {
        owner["id"]: {"id": owner["id"], "display_name": "owner"},
        claimant["id"]: {"id": claimant["id"], "display_name": "claimant"},
    }
    for participant in (owner, claimant):
        rows = rpc(participant, "claim_participants", {"p_claim_id": c})
        assert {row["id"]: row for row in rows} == expected
    for unrelated in (outsider, admin):
        denied = rpc(unrelated, "claim_participants", {"p_claim_id": c}, ok=False)
        assert denied.status_code == 403
    assert not request(
        "/rest/v1/rpc/claim_participants", method="POST", body={"p_claim_id": c}
    ).is_success
    rpc(owner, "claim_participants", {"p_claim_id": str(uuid.uuid4())}, ok=False)
    # The scoped name lookup must not widen general profile-table access.
    assert read(owner, "profiles", f"&id=eq.{claimant['id']}") == []
    assert read(claimant, "profiles", f"&id=eq.{owner['id']}") == []
    rpc(owner, "decide_claim", {"p_claim_id": c, "p_approve": True})
    assert len(rpc(claimant, "claim_participants", {"p_claim_id": c})) == 2
    with psycopg.connect(DB) as db:
        db.execute("update profiles set suspended=true where id=%s", (claimant["id"],))
    try:
        denied = rpc(claimant, "claim_participants", {"p_claim_id": c}, ok=False)
        assert denied.status_code == 403
    finally:
        with psycopg.connect(DB) as db:
            db.execute("update profiles set suspended=false where id=%s", (claimant["id"],))


def test_legacy_confirmations_cannot_bypass_handover(users):
    owner, a, *_ = users
    _, _, c = approved(users)
    meeting(users, c)
    rpc(a, "confirm_return", {"p_claim_id": c}, ok=False)
    rpc(owner, "confirm_return", {"p_claim_id": c}, ok=False)
    assert read(a, "claims", f"&id=eq.{c}")[0]["status"] == "approved"


def test_cancel_and_dispute_block_delivery(users):
    owner, a, _, _admin = users
    _, _, c = approved(users)
    m = meeting(users, c)
    rpc(owner, "answer_meeting", {"p_meeting_id": m, "p_accept": False})
    rpc(owner, "complete_handover", {"p_claim_id": c}, ok=False)
    meeting(users, c)
    rpc(owner, "dispute_claim", {"p_claim_id": c, "p_reason": "Cần xem xét lại bằng chứng sở hữu."})
    rpc(owner, "complete_handover", {"p_claim_id": c}, ok=False)
    assert rpc(a, "handover_status", {"p_claim_id": c}) is None


def test_worker_revision_guard_and_access(users):
    owner = users[0]
    rid = report(owner)
    vector = "[" + ",".join(["1"] + ["0"] * 767) + "]"
    with psycopg.connect(DB, autocommit=True) as db:
        # Test role cannot read evidence or even claim metadata.
        db.execute("set role lostlink_worker")
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            db.execute("select * from public.claim_evidence")
        db.execute("reset role")
        # Isolate fixture job without mutating other users or jobs.
        token = uuid.uuid4()
        job = db.execute(
            "update public.ai_jobs set status='running',lease_token=%s,lease_until=now()+interval '5 minutes' where report_id=%s returning id",
            (token, rid),
        ).fetchone()[0]
        rpc(
            owner,
            "save_report",
            {
                "p_id": rid,
                "p_kind": "FOUND",
                "p_title": "Đã sửa tin thử nghiệm",
                "p_description": "Mô tả mới khác với phiên bản đang xử lý.",
                "p_category": "bags",
                "p_area": "TP.HCM",
                "p_occurred_at": datetime.now(UTC).isoformat(),
            },
        )
        db.execute("set role lostlink_worker")
        accepted = db.execute(
            "select public.finish_ai_job(%s,%s,%s::extensions.vector,null,%s::extensions.vector,%s)",
            (job, token, vector, vector, "test-model"),
        ).fetchone()[0]
        assert accepted is False
        db.execute("reset role")
        assert (
            db.execute("select count(*) from public.embeddings where report_id=%s", (rid,)).fetchone()[0] == 0
        )


def test_suspend_and_hidden_report(users):
    owner, a, _, admin = users
    found = report(owner)
    rpc(
        admin,
        "admin_action",
        {"p_action": "hide", "p_target": found, "p_note": "Thử ẩn tin kiểm duyệt"},
    )
    assert read(a, "reports", f"&id=eq.{found}") == []
    assert read(owner, "reports", f"&id=eq.{found}")
    rpc(
        admin,
        "admin_action",
        {"p_action": "unhide", "p_target": found, "p_note": "Kết thúc thử ẩn tin"},
    )
    rpc(
        admin,
        "admin_action",
        {"p_action": "suspend", "p_target": a["id"], "p_note": "Thử khóa tài khoản không có hồ sơ"},
        ok=False,
    )
    # Legacy suspended accounts remain denied operational reads, with recovery retained.
    with psycopg.connect(DB) as db:
        db.execute("update profiles set suspended=true where id=%s", (a["id"],))
    try:
        assert read(a, "reports") == []
        rpc(a, "save_report", {"p_id": str(uuid.uuid4()), "p_kind": "LOST", "p_title": "Tin bị chặn", "p_description": "Mô tả đủ dài cho tài khoản bị khóa.", "p_category": "bags", "p_area": "Đà Nẵng", "p_occurred_at": datetime.now(UTC).isoformat()}, ok=False)
        assert rpc(a, "my_accountability")["suspended"]
    finally:
        rpc(admin, "admin_action", {"p_action": "restore", "p_target": a["id"], "p_note": "Khôi phục khóa cũ sau khi kiểm thử"})


def test_media_limits_and_private_evidence(users):
    owner, a, b, _ = users
    found = report(owner)
    c = claim(a, found)
    image = io.BytesIO()
    exif = Image.Exif()
    exif[270] = "private exif test"
    Image.new("RGB", (50, 40), "brown").save(image, "JPEG", exif=exif)

    def upload(user, fields):
        return httpx.post(
            API + "/media",
            headers={"Authorization": "Bearer " + user["token"]},
            data=fields,
            files={"file": ("test.jpg", image.getvalue(), "image/jpeg")},
            timeout=30,
        )

    for _ in range(3):
        res = upload(owner, {"report_id": found})
        assert res.is_success, res.text
    assert upload(owner, {"report_id": found}).status_code == 400
    assert upload(b, {"report_id": found}).status_code == 403
    result = upload(a, {"claim_id": c})
    assert result.is_success, result.text
    mid = result.json()["id"]
    denied = httpx.get(API + "/media/" + mid, headers={"Authorization": "Bearer " + b["token"]})
    assert denied.status_code == 404
    allowed = httpx.get(API + "/media/" + mid, headers={"Authorization": "Bearer " + owner["token"]})
    assert allowed.status_code == 200
    assert not Image.open(io.BytesIO(allowed.content)).getexif()
    assert read(b, "media", f"&claim_id=eq.{c}") == []


def test_current_embedding_and_semantic_search(users):
    owner, a, _b, _ = users
    rid = report(owner)
    vector = "[" + ",".join(["1"] + ["0"] * 767) + "]"
    with psycopg.connect(DB, autocommit=True) as db:
        token = uuid.uuid4()
        job = db.execute(
            "update public.ai_jobs set status='running',lease_token=%s,lease_until=now()+interval '5 minutes' where report_id=%s returning id",
            (token, rid),
        ).fetchone()[0]
        db.execute("set role lostlink_worker")
        assert db.execute(
            "select public.finish_ai_job(%s,%s,%s::extensions.vector,null,%s::extensions.vector,%s)",
            (job, token, vector, vector, "integration-model"),
        ).fetchone()[0]
    rows = rpc(
        a,
        "semantic_search",
        {"p_vector": vector, "p_kind": "FOUND", "p_model": "integration-model"},
    )
    assert rid in [r["id"] for r in rows]
    assert len(rows) <= 5
    rpc(owner, "archive_report", {"p_report_id": rid})
    rows = rpc(
        a,
        "semantic_search",
        {"p_vector": vector, "p_kind": "FOUND", "p_model": "integration-model"},
    )
    assert rid not in [r["id"] for r in rows]


def test_meeting_retry_does_not_invalidate_handover(users):
    owner, a, *_ = users
    _, _, c = approved(users)
    args = {
        "p_claim_id": c,
        "p_place": "Quầy lễ tân công cộng",
        "p_scheduled_at": (datetime.now(UTC) + timedelta(days=1)).isoformat(),
        "p_request_id": str(uuid.uuid4()),
    }
    m = rpc(owner, "propose_meeting", args)
    rpc(a, "answer_meeting", {"p_meeting_id": m, "p_accept": True})
    assert rpc(owner, "propose_meeting", args) == m
    assert read(a, "meetings", f"&id=eq.{m}")[0]["status"] == "accepted"
    assert rpc(owner, "complete_handover", {"p_claim_id": c}) is True


def test_live_pretrained_search(users):
    a = users[1]
    result = httpx.post(
        API + "/search",
        headers={"Authorization": "Bearer " + a["token"]},
        data={"text": "Ví màu nâu tại TP.HCM", "kind": "FOUND"},
        timeout=90,
    )
    assert result.is_success, result.text
    data = result.json()
    assert data["model"].startswith("google/siglip2-base-patch16-224@")
    assert len(data["results"]) <= 5
    assert all(r["kind"] == "FOUND" for r in data["results"])


def test_long_text_search_is_truncated_to_pretrained_context(users):
    a = users[1]
    result = httpx.post(
        API + "/search",
        headers={"Authorization": "Bearer " + a["token"]},
        data={"text": ("ví màu nâu tại trường học " * 100)[:3000], "kind": "FOUND"},
        timeout=90,
    )
    assert result.is_success, result.text
    assert result.json()["model"].endswith(":pad64-salience-v2")


def test_ai_match_radar_notifies_once_and_returns_reasons(users):
    owner, claimant, *_ = users
    lost_id = report(claimant, "LOST")
    found_id = report(owner, "FOUND")
    vector = "[" + ",".join(["0", "1"] + ["0"] * 766) + "]"
    with psycopg.connect(DB, autocommit=True) as db:
        for rid in (lost_id, found_id):
            token = uuid.uuid4()
            job = db.execute(
                "update public.ai_jobs set status='running',lease_token=%s,lease_until=now()+interval '5 minutes' where report_id=%s returning id",
                (token, rid),
            ).fetchone()[0]
            db.execute("set role lostlink_worker")
            assert db.execute(
                "select public.finish_ai_job(%s,%s,%s::extensions.vector,%s::extensions.vector,%s::extensions.vector,%s)",
                (job, token, vector, vector, vector, "radar-test-model"),
            ).fetchone()[0]
            db.execute("reset role")

    notices = read(claimant, "notifications", f"&report_id=eq.{found_id}")
    assert len(notices) == 1
    assert "Gợi ý AI mới" in notices[0]["title"]

    suggestions = rpc(claimant, "get_suggestions", {"p_report_id": lost_id})
    matched = [s for s in suggestions if s["id"] == found_id]
    assert matched
    assert "Tương đồng hình ảnh" in matched[0]["reasons"]
    assert "Cùng danh mục" in matched[0]["reasons"]
    progress = rpc(claimant, "my_report_activity", {"p_report_ids": [lost_id]})
    assert progress[0]["suggestion_count"] == len(suggestions)
