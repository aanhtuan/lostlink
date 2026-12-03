"""Server authorization and handover lifecycle on isolated local Supabase."""
import concurrent.futures

import psycopg
from test_workflow import DB, approved, meeting, pytestmark, read, request, rpc, users

__all__ = ["users", "pytestmark"]


def issue(recipient, claim_id):
    return rpc(recipient, "issue_handover_code", {"p_claim_id": claim_id})["code"]


def verify(holder, claim_id, code):
    return rpc(holder, "verify_handover_code", {"p_claim_id": claim_id, "p_code": code})


def test_handover_roles_secrets_and_legacy_bypass(users):
    owner, recipient, outsider, admin = users
    _, _, c = approved(users)
    rpc(recipient, "issue_handover_code", {"p_claim_id": c}, ok=False)
    meeting(users, c)
    for denied in (owner, outsider, admin):
        rpc(denied, "issue_handover_code", {"p_claim_id": c}, ok=False)
    code = issue(recipient, c)
    assert len(code) == 6 and code.isdigit()
    for denied in (recipient, outsider, admin):
        rpc(denied, "verify_handover_code", {"p_claim_id": c, "p_code": code}, ok=False)
    assert not request("/rest/v1/rpc/issue_handover_code", method="POST", body={"p_claim_id": c}).is_success
    assert not request("/rest/v1/handovers?select=code_hash,salt", owner["token"]).is_success
    assert read(outsider, "handover_events", f"&claim_id=eq.{c}") == []
    rpc(admin, "handover_status", {"p_claim_id": c}, ok=False)
    rpc(owner, "confirm_return", {"p_claim_id": c}, ok=False)
    rpc(owner, "require_handover", {"p_claim_id": c}, ok=False)
    assert not request("/rest/v1/handovers", owner["token"], "PATCH", {"verified_at": "2026-12-01T00:00:00Z"}).is_success
    with psycopg.connect(DB) as db:
        stored = db.execute("select code_hash,salt from handovers where claim_id=%s", (c,)).fetchone()
        assert code.encode() not in bytes(stored[0])


def test_code_completes_atomically_and_retry_safe(users):
    owner, recipient, *_ = users
    found, lost, c = approved(users)
    meeting(users, c)
    code = issue(recipient, c)
    assert verify(owner, c, code)["ok"]
    assert verify(owner, c, code)["ok"]
    assert read(owner, "claims", f"&id=eq.{c}")[0]["status"] == "completed"
    for user, rid in ((owner, found), (recipient, lost)):
        assert read(user, "reports", f"&id=eq.{rid}")[0]["status"] == "returned"
    assert len(read(owner, "handover_events", f"&claim_id=eq.{c}&event=eq.verified")) == 1
    with psycopg.connect(DB) as db:
        assert db.execute("select code_hash is null and salt is null from handovers where claim_id=%s", (c,)).fetchone()[0]


def test_invalid_expired_and_regenerated_codes(users):
    owner, recipient, *_ = users
    _, _, c = approved(users)
    meeting(users, c)
    first = issue(recipient, c)
    wrong = "000001" if first != "000001" else "000002"
    assert not verify(owner, c, wrong)["ok"]
    with psycopg.connect(DB) as db:
        assert db.execute("select attempts from handovers where claim_id=%s", (c,)).fetchone()[0] == 1
        db.execute("update handovers set expires_at=now()-interval '1 minute' where claim_id=%s", (c,))
    assert not verify(owner, c, first)["ok"]
    second = issue(recipient, c)
    # Use the stored digest to prove the replacement, avoiding random-code collision assumptions.
    with psycopg.connect(DB) as db:
        assert db.execute("select code_hash=extensions.digest(salt::text||%s,'sha256'),attempts from handovers where claim_id=%s", (second, c)).fetchone() == (True, 1)
    assert verify(owner, c, second)["ok"]


def test_five_failures_persist_and_generation_cannot_bypass(users):
    owner, recipient, *_ = users
    _, _, c = approved(users)
    meeting(users, c)
    code = issue(recipient, c)
    wrong = "000001" if code != "000001" else "000002"
    for i in range(5):
        assert not verify(owner, c, wrong)["ok"]
    assert not verify(owner, c, code)["ok"]
    rpc(recipient, "issue_handover_code", {"p_claim_id": c}, ok=False)
    with psycopg.connect(DB) as db:
        assert db.execute("select attempts,blocked_until>now() from handovers where claim_id=%s", (c,)).fetchone() == (5, True)
        db.execute("update handovers set blocked_until=now()-interval '1 second' where claim_id=%s", (c,))
    assert verify(owner, c, issue(recipient, c))["ok"]


def test_cancel_or_replace_invalidates_code(users):
    owner, recipient, *_ = users
    _, _, c = approved(users)
    m = meeting(users, c)
    code = issue(recipient, c)
    rpc(owner, "answer_meeting", {"p_meeting_id": m, "p_accept": False})
    rpc(owner, "verify_handover_code", {"p_claim_id": c, "p_code": code}, ok=False)
    meeting(users, c)
    assert not verify(owner, c, code)["ok"]
    assert verify(owner, c, issue(recipient, c))["ok"]


def test_unilateral_report_is_not_completion_or_penalty(users):
    owner, recipient, *_ = users
    found, _, c = approved(users)
    meeting(users, c)
    rpc(recipient, "report_delivery", {"p_claim_id": c}, ok=False)
    rpc(owner, "report_delivery", {"p_claim_id": c})
    rpc(owner, "report_delivery", {"p_claim_id": c})
    assert len(read(owner, "handover_events", f"&claim_id=eq.{c}&event=eq.delivery_reported")) == 1
    assert read(owner, "reports", f"&id=eq.{found}")[0]["status"] == "open"
    assert read(recipient, "profiles", f"&id=eq.{recipient['id']}")[0]["suspended"] is False
    assert rpc(recipient, "handover_status", {"p_claim_id": c})["reported_at"]
    rpc(recipient, "dispute_claim", {"p_claim_id": c, "p_reason": "Tôi chưa nhận được đồ như đã thông báo."})
    rpc(owner, "verify_handover_code", {"p_claim_id": c, "p_code": "123456"}, ok=False)


def test_completed_return_can_be_reported_without_releasing_inventory(users):
    owner, recipient, *_ = users
    found, _, c = approved(users)
    meeting(users, c)
    assert verify(owner, c, issue(recipient, c))["ok"]
    args = {"p_claim_id": c, "p_reason": "Có vấn đề cần xem xét sau khi bàn giao đồ."}
    rpc(recipient, "dispute_claim", args)
    rpc(recipient, "dispute_claim", args)
    assert read(owner, "claims", f"&id=eq.{c}")[0]["status"] == "completed"
    assert read(owner, "reports", f"&id=eq.{found}")[0]["status"] == "returned"
    assert len(read(recipient, "abuse_reports", f"&claim_id=eq.{c}&resolved=eq.false")) == 1


def test_concurrent_verification_is_once_and_dispute_blocks_completion(users):
    owner, recipient, *_ = users
    _, _, c = approved(users)
    meeting(users, c)
    code = issue(recipient, c)
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        assert all(r["ok"] for r in pool.map(lambda _: verify(owner, c, code), range(2)))
    assert len(read(owner, "handover_events", f"&claim_id=eq.{c}&event=eq.verified")) == 1
    _, _, c2 = approved(users)
    meeting(users, c2)
    code2 = issue(recipient, c2)
    rpc(recipient, "dispute_claim", {"p_claim_id": c2, "p_reason": "Chưa nhận được đồ, cần xem lại trước khi hoàn tất."})
    rpc(owner, "verify_handover_code", {"p_claim_id": c2, "p_code": code2}, ok=False)
