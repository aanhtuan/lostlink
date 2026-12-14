"""Verify permanent deletion and its boundaries against isolated real services."""

import io
import time

import httpx
import psycopg
from PIL import Image
from test_workflow import API, DB, SERVICE, URL, claim, pytestmark, read, report, request, rpc, users

__all__ = ["users", "pytestmark"]


def test_owner_permanently_deletes_report_and_photo(users):
    author, _, outsider, admin = users
    rid = report(author, "LOST")
    args = {"p_report_id": rid}
    for other in (outsider, admin):
        assert rpc(other, "delete_own_report", args, ok=False).status_code == 403
    assert not request("/rest/v1/rpc/delete_own_report", method="POST", body=args).is_success
    assert read(author, "reports", f"&id=eq.{rid}")
    assert not request("/rest/v1/report_photo_deletions?select=*", author["token"]).is_success

    photo = io.BytesIO()
    Image.new("RGB", (40, 30), "brown").save(photo, "JPEG")
    auth = {"Authorization": "Bearer " + author["token"]}
    uploaded = httpx.post(
        API + "/media",
        headers=auth,
        data={"report_id": rid},
        files={"file": ("test.jpg", photo.getvalue(), "image/jpeg")},
        timeout=30,
    )
    assert uploaded.is_success, uploaded.text
    mid = uploaded.json()["id"]
    photo_path = read(author, "media", f"&id=eq.{mid}")[0]["object_path"]
    url = f"{URL}/storage/v1/object/report-photos/{photo_path}"
    storage_headers = {"apikey": SERVICE, "Authorization": f"Bearer {SERVICE}"}
    assert httpx.get(url, headers=storage_headers).status_code == 200
    with psycopg.connect(DB, autocommit=True) as db:
        db.execute(
            "insert into public.notifications(recipient,title,report_id) values (%s,'Gợi ý thử',%s)",
            (author["id"], rid),
        )
        rpc(author, "delete_own_report", args)
        assert not db.execute("select 1 from public.reports where id=%s", (rid,)).fetchone()
        assert not db.execute("select 1 from public.ai_jobs where report_id=%s", (rid,)).fetchone()
        assert not db.execute("select 1 from public.notifications where report_id=%s", (rid,)).fetchone()
        assert read(author, "media", f"&id=eq.{mid}") == []
        assert httpx.get(API + f"/media/{mid}", headers=auth).status_code == 404

        # Let the running API process the durable cleanup queue.
        deadline = time.monotonic() + 20
        while time.monotonic() < deadline:
            queued = db.execute(
                "select 1 from public.report_photo_deletions where object_path=%s", (photo_path,)
            ).fetchone()
            if not queued:
                break
            time.sleep(0.25)
        assert not queued
        assert not db.execute(
            "select 1 from storage.objects where bucket_id='report-photos' and name=%s", (photo_path,)
        ).fetchone()
        assert httpx.get(url, headers=storage_headers).status_code in (400, 404)


def test_archive_can_be_deleted_but_claims_and_moderation_are_preserved(users):
    author, responder, _, admin = users
    archived = report(author)
    rpc(author, "archive_report", {"p_report_id": archived})
    rpc(author, "delete_own_report", {"p_report_id": archived})
    assert not read(author, "reports", f"&id=eq.{archived}")

    found = report(author)
    lost = report(responder, "LOST")
    case = claim(responder, found, lost)
    for user, rid in ((author, found), (responder, lost)):
        denied = rpc(user, "delete_own_report", {"p_report_id": rid}, ok=False)
        assert "hồ sơ kiểm duyệt" in denied.json()["message"]
        assert read(user, "reports", f"&id=eq.{rid}")
    assert read(author, "claim_evidence", f"&claim_id=eq.{case}")

    flagged = report(author)
    rpc(responder, "report_abuse", {"p_report_id": flagged, "p_reason": "Nội dung cần kiểm tra trong bộ thử nghiệm."})
    rpc(author, "delete_own_report", {"p_report_id": flagged}, ok=False)
    assert read(admin, "abuse_reports", f"&report_id=eq.{flagged}")
