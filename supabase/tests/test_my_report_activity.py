"""Author's post progress and the self-recovered transition."""

import uuid

from test_workflow import claim, pytestmark, read, report, rpc, users

__all__ = ["users", "pytestmark"]


def test_activity_is_private_and_marking_recovered_keeps_the_record(users):
    owner, finder, outsider, admin = users
    rid = report(owner, "LOST")
    claim_id = claim(finder, rid)
    params = {"p_report_id": rid}
    activity = {"p_report_ids": [rid]}

    assert rpc(owner, "my_report_activity", activity) == [{
        "report_id": rid,
        "pending_count": 1,
        "next_claim_id": claim_id,
        "next_claim_status": "pending",
        "awaiting_peer": False,
        "suggestion_count": 0,
    }]
    for caller in (finder, outsider, admin):
        assert rpc(caller, "my_report_activity", activity) == []
        assert rpc(caller, "mark_report_self_recovered", params, ok=False).status_code == 403

    rpc(owner, "mark_report_self_recovered", params)
    rpc(owner, "mark_report_self_recovered", params)
    saved = read(owner, "reports", f"&id=eq.{rid}")[0]
    assert saved["status"] == "archived"
    assert saved["self_recovered_at"] and not saved["return_unverified"]
    assert read(finder, "claims", f"&id=eq.{claim_id}")[0]["status"] == "rejected"
    assert len(read(finder, "notifications", f"&claim_id=eq.{claim_id}")) == 1
    assert read(finder, "claim_evidence", f"&claim_id=eq.{claim_id}")
    assert rpc(owner, "my_report_activity", activity)[0]["pending_count"] == 0
    rpc(finder, "submit_claim", {
        "p_report_id": rid,
        "p_evidence": "Không thể kết nối một tin đã kết thúc.",
        "p_request_id": str(uuid.uuid4()),
    }, ok=False)


def test_linked_activity_and_approved_handover_block_closing(users):
    holder, lost_owner, *_ = users
    lost = report(lost_owner, "LOST")
    found = report(holder)
    cid = claim(lost_owner, found, lost)
    linked = rpc(lost_owner, "my_report_activity", {"p_report_ids": [lost]})[0]
    assert linked["awaiting_peer"] and linked["pending_count"] == 0 and linked["next_claim_id"] == cid

    rpc(holder, "decide_claim", {"p_claim_id": cid, "p_approve": True})
    approved = rpc(lost_owner, "my_report_activity", {"p_report_ids": [lost]})[0]
    assert approved["next_claim_status"] == "approved"
    rpc(lost_owner, "mark_report_self_recovered", {"p_report_id": lost}, ok=False)
    saved = read(lost_owner, "reports", f"&id=eq.{lost}")[0]
    assert saved["status"] == "open" and saved["self_recovered_at"] is None
    assert read(holder, "claims", f"&id=eq.{cid}")[0]["status"] == "approved"
    rpc(holder, "mark_report_self_recovered", {"p_report_id": found}, ok=False)
