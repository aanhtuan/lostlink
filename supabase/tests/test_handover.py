"""Holder-confirmed delivery, recipient reports and historical preservation."""
import concurrent.futures
import uuid

import psycopg
from test_workflow import DB, approved, claim, meeting, pytestmark, read, report, request, rpc, users

__all__ = ["users", "pytestmark"]


def complete(holder, claim_id):
    return rpc(holder, "complete_handover", {"p_claim_id": claim_id})


def test_holder_only_and_retired_endpoints_cannot_complete(users):
    owner, recipient, outsider, admin = users
    _, _, c = approved(users)
    meeting(users, c)
    for denied in (recipient, outsider, admin):
        rpc(denied, "complete_handover", {"p_claim_id": c}, ok=False)
    assert not request("/rest/v1/rpc/complete_handover", method="POST", body={"p_claim_id": c}).is_success
    for actor in (owner, recipient, outsider, admin):
        for endpoint in ("issue_handover_code", "verify_handover_code", "confirm_return", "report_delivery"):
            args = {"p_claim_id": c}
            if endpoint == "verify_handover_code":
                args["p_code"] = "123456"
            rpc(actor, endpoint, args, ok=False)
    rpc(owner, "require_handover", {"p_claim_id": c}, ok=False)
    rpc(admin, "handover_status", {"p_claim_id": c}, ok=False)
    assert read(outsider, "handover_events", f"&claim_id=eq.{c}") == []
    assert not request("/rest/v1/handovers?select=code_hash,salt", owner["token"]).is_success
    assert not request("/rest/v1/handovers", owner["token"], "PATCH", {"delivered_at": "2026-12-01T00:00:00Z"}).is_success
    assert read(owner, "claims", f"&id=eq.{c}")[0]["status"] == "approved"


def test_holder_completes_both_reports_immediately_and_retry_safe(users):
    owner, recipient, outsider, _ = users
    found = report(owner)
    pending = claim(outsider, found)
    lost = report(recipient, "LOST")
    c = claim(recipient, found, lost)
    rpc(owner, "decide_claim", {"p_claim_id": c, "p_approve": True})
    meeting(users, c)
    assert complete(owner, c) is True  # No recipient action/code.
    status = rpc(recipient, "handover_status", {"p_claim_id": c})
    assert status["delivered_at"] and status["verified_at"] is None
    assert complete(owner, c) is True
    assert rpc(recipient, "handover_status", {"p_claim_id": c}) == status
    assert read(owner, "claims", f"&id=eq.{c}")[0]["status"] == "completed"
    assert read(owner, "claims", f"&id=eq.{pending}")[0]["status"] == "rejected"
    for user, rid in ((owner, found), (recipient, lost)):
        assert read(user, "reports", f"&id=eq.{rid}")[0]["status"] == "returned"
        notifications = read(user, "notifications", f"&claim_id=eq.{c}")
        done = [n for n in notifications if "xác nhận giao đồ" in n["title"]]
        assert len(done) == 1 and done[0]["report_id"] == found
    notice = [n for n in read(recipient, "notifications", f"&claim_id=eq.{c}") if "xác nhận giao đồ" in n["title"]][0]
    assert "chưa nhận" in notice["title"].lower() and "báo cáo" in notice["title"].lower()
    events = read(owner, "handover_events", f"&claim_id=eq.{c}&event=eq.delivery_confirmed")
    assert len(events) == 1 and events[0]["actor_id"] == owner["id"]
    assert events[0]["created_at"] == status["delivered_at"]


def test_accepted_current_meeting_required(users):
    owner, recipient, *_ = users
    _, _, c = approved(users)
    rpc(owner, "complete_handover", {"p_claim_id": c}, ok=False)
    m = meeting(users, c)
    rpc(owner, "answer_meeting", {"p_meeting_id": m, "p_accept": False})
    rpc(owner, "complete_handover", {"p_claim_id": c}, ok=False)
    args = {"p_claim_id": c, "p_place": "Quầy tiếp nhận Đà Nẵng", "p_scheduled_at": "2030-12-03T10:00:00Z", "p_request_id": str(uuid.uuid4())}
    new = rpc(owner, "propose_meeting", args)
    rpc(owner, "complete_handover", {"p_claim_id": c}, ok=False)
    rpc(recipient, "answer_meeting", {"p_meeting_id": new, "p_accept": True})
    assert complete(owner, c)


def test_hidden_and_inactive_participants_cannot_complete(users):
    owner, recipient, *_ = users
    found, _, c = approved(users)
    meeting(users, c)
    with psycopg.connect(DB) as db:
        db.execute("update reports set hidden=true where id=%s", (found,))
    try:
        rpc(owner, "complete_handover", {"p_claim_id": c}, ok=False)
    finally:
        with psycopg.connect(DB) as db:
            db.execute("update reports set hidden=false where id=%s", (found,))
    for user in (owner, recipient):
        with psycopg.connect(DB) as db:
            db.execute("update profiles set suspended=true where id=%s", (user["id"],))
        try:
            rpc(owner, "complete_handover", {"p_claim_id": c}, ok=False)
        finally:
            with psycopg.connect(DB) as db:
                db.execute("update profiles set suspended=false where id=%s", (user["id"],))
    with psycopg.connect(DB) as db:
        case_id = db.execute("insert into abuse_reports(creator_id,report_id,claim_id,reason,resolved) values(%s,%s,%s,%s,true) returning id", (owner["id"], found, c, "Synthetic reviewed case for a suspension guard.")).fetchone()[0]
        sanction = db.execute("insert into account_sanctions(case_id,user_id,action,reason,expires_at) values(%s,%s,'suspension',%s,now()+interval '7 days') returning id", (case_id, recipient["id"], "Synthetic suspension to verify counterpart guard.")).fetchone()[0]
    try:
        rpc(owner, "complete_handover", {"p_claim_id": c}, ok=False)
    finally:
        with psycopg.connect(DB) as db:
            db.execute("update account_sanctions set revoked_at=now() where id=%s", (sanction,))
    assert complete(owner, c)


def test_pending_withdrawn_and_precompletion_dispute_denied(users):
    owner, recipient, *_ = users
    c = claim(recipient, report(owner))
    rpc(owner, "complete_handover", {"p_claim_id": c}, ok=False)
    _, _, withdrawn = approved(users)
    meeting(users, withdrawn)
    rpc(recipient, "withdraw_claim", {"p_claim_id": withdrawn})
    rpc(owner, "complete_handover", {"p_claim_id": withdrawn}, ok=False)
    _, _, disputed = approved(users)
    meeting(users, disputed)
    rpc(recipient, "dispute_claim", {"p_claim_id": disputed, "p_reason": "Chưa nhận đồ, cần xem lại trước khi hoàn tất."})
    rpc(owner, "complete_handover", {"p_claim_id": disputed}, ok=False)


def test_legacy_unverified_metadata_does_not_block_or_autocomplete(users):
    owner, recipient, *_ = users
    _, _, c = approved(users)
    m = meeting(users, c)
    with psycopg.connect(DB) as db:
        db.execute("insert into handovers(claim_id,meeting_id,code_hash,salt,expires_at,attempts,blocked_until,reported_at) values(%s,%s,%s,gen_random_uuid(),now()+interval '10 minutes',5,now()+interval '10 minutes',now())", (c, m, b"retired challenge"))
        db.execute("insert into handover_events(claim_id,meeting_id,actor_id,event) values(%s,%s,%s,'delivery_reported')", (c, m, owner["id"]))
    assert read(owner, "claims", f"&id=eq.{c}")[0]["status"] == "approved"
    assert complete(owner, c)
    with psycopg.connect(DB) as db:
        assert db.execute("select code_hash is null and salt is null and expires_at is null and blocked_until is null,attempts from handovers where claim_id=%s", (c,)).fetchone() == (True, 0)
    assert len(read(recipient, "handover_events", f"&claim_id=eq.{c}&event=eq.delivery_reported")) == 1


def test_completed_return_report_preserves_inventory_no_automatic_sanction(users):
    owner, recipient, *_ = users
    found, lost, c = approved(users)
    meeting(users, c)
    assert complete(owner, c)
    args = {"p_claim_id": c, "p_reason": "Người giao xác nhận nhưng tôi chưa nhận được đồ."}
    rpc(recipient, "dispute_claim", args)
    rpc(recipient, "dispute_claim", args)
    assert complete(owner, c)  # Retry cannot close the complaint or repeat delivery.
    assert read(owner, "claims", f"&id=eq.{c}")[0]["status"] == "completed"
    for actor, rid in ((owner, found), (recipient, lost)):
        assert read(actor, "reports", f"&id=eq.{rid}")[0]["status"] == "returned"
    cases = read(recipient, "abuse_reports", f"&claim_id=eq.{c}&resolved=eq.false")
    assert len(cases) == 1 and cases[0]["subject_id"] == owner["id"]
    for actor in (owner, recipient):
        assert read(actor, "account_sanctions", f"&case_id=eq.{cases[0]['id']}") == []
    assert len(read(owner, "handover_events", f"&claim_id=eq.{c}&event=eq.delivery_confirmed")) == 1


def test_concurrent_completion_and_report_are_serialized(users):
    owner, recipient, *_ = users
    _, _, c = approved(users)
    meeting(users, c)
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        assert all(pool.map(lambda _: complete(owner, c), range(2)))
    assert len(read(owner, "handover_events", f"&claim_id=eq.{c}&event=eq.delivery_confirmed")) == 1
    found, _, c2 = approved(users)
    meeting(users, c2)
    def race(action):
        endpoint = "complete_handover" if action == "complete" else "dispute_claim"
        args = {"p_claim_id": c2}
        if action != "complete":
            args["p_reason"] = "Chưa nhận được đồ và cần xem xét việc bàn giao."
        return request('/rest/v1/rpc/'+endpoint, (owner if action == 'complete' else recipient)["token"], "POST", args)
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(race, ("complete", "report")))
    assert results[1].is_success
    status = read(owner, "claims", f"&id=eq.{c2}")[0]["status"]
    assert status == ("completed" if results[0].is_success else "disputed")
    assert read(owner, "reports", f"&id=eq.{found}")[0]["status"] == ("returned" if results[0].is_success else "open")
    assert len(read(recipient, "abuse_reports", f"&claim_id=eq.{c2}&resolved=eq.false")) == 1


def test_historical_code_completion_is_preserved(users):
    owner, recipient, *_ = users
    found, lost, c = approved(users)
    m = meeting(users, c)
    with psycopg.connect(DB) as db:
        db.execute("insert into handovers(claim_id,meeting_id,verified_at) values(%s,%s,now())", (c, m))
        db.execute("insert into handover_events(claim_id,meeting_id,actor_id,event) values(%s,%s,%s,'verified')", (c, m, owner["id"]))
        db.execute("update claims set status='completed' where id=%s", (c,))
        db.execute("update reports set status='returned' where id in (%s,%s)", (found, lost))
    before = rpc(recipient, "handover_status", {"p_claim_id": c})
    assert complete(owner, c)
    assert rpc(recipient, "handover_status", {"p_claim_id": c}) == before
    assert before["verified_at"] and before["delivered_at"] is None
    assert len(read(owner, "handover_events", f"&claim_id=eq.{c}")) == 1
