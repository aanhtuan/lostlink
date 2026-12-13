"""Both connection directions share privacy, approval and holder-only delivery."""

import concurrent.futures
import uuid

import pytest
from test_workflow import claim, meeting, pytestmark, read, report, request, rpc, users

__all__ = ["users", "pytestmark"]


@pytest.mark.parametrize("kind", ["LOST", "FOUND"])
def test_connection_roundtrip_and_private_roles(users, kind):
    author, responder, outsider, admin = users
    rid = report(author, kind)
    c = claim(responder, rid)
    holder, recipient = (responder, author) if kind == "LOST" else (author, responder)
    assert len(read(author, "claim_evidence", f"&claim_id=eq.{c}")) == 1
    for other in (outsider, admin):
        assert read(other, "claim_evidence", f"&claim_id=eq.{c}") == []
        rpc(other, "claim_participants", {"p_claim_id": c}, ok=False)
    rpc(responder, "decide_claim", {"p_claim_id": c, "p_approve": True}, ok=False)
    rpc(responder, "send_message", {"p_claim_id": c, "p_body": "Xin kết nối trả đồ.", "p_request_id": str(uuid.uuid4())}, ok=False)
    rpc(author, "decide_claim", {"p_claim_id": c, "p_approve": True})
    for actor in (author, responder):
        rpc(actor, "send_message", {"p_claim_id": c, "p_body": "Hẹn gặp tại quầy tiếp nhận.", "p_request_id": str(uuid.uuid4())})
    assert len(read(author, "messages", f"&claim_id=eq.{c}")) == 2
    assert read(outsider, "messages", f"&claim_id=eq.{c}") == []
    rpc(holder, "complete_handover", {"p_claim_id": c}, ok=False)
    meeting(users, c)
    for other in (recipient, outsider, admin):
        rpc(other, "complete_handover", {"p_claim_id": c}, ok=False)
    assert rpc(holder, "complete_handover", {"p_claim_id": c}) is True
    assert rpc(holder, "complete_handover", {"p_claim_id": c}) is True
    assert read(author, "reports", f"&id=eq.{rid}")[0]["status"] == "returned"
    events = read(holder, "handover_events", f"&claim_id=eq.{c}&event=eq.delivery_confirmed")
    assert len(events) == 1 and events[0]["actor_id"] == holder["id"]
    notices = read(recipient, "notifications", f"&claim_id=eq.{c}")
    assert len([n for n in notices if "Nếu chưa nhận được đồ" in n["title"]]) == 1
    rpc(recipient, "dispute_claim", {"p_claim_id": c, "p_reason": "Người giao xác nhận nhưng tôi chưa nhận được đồ."})
    cases = read(recipient, "abuse_reports", f"&claim_id=eq.{c}&resolved=eq.false")
    assert len(cases) == 1 and cases[0]["subject_id"] == holder["id"]
    assert read(holder, "account_sanctions", f"&case_id=eq.{cases[0]['id']}") == []
    for party in (holder, recipient):
        rpc(party, "submit_case_statement", {
            "p_case_id": cases[0]["id"],
            "p_body": "Giải trình của tôi về buổi hẹn bàn giao.",
        })
    rpc(admin, "review_case", {
        "p_case_id": cases[0]["id"], "p_resolution": "close_unverified", "p_target": holder["id"],
        "p_action": "warning", "p_reason": "Đã nghe giải trình hai bên và xác minh việc giao trả.",
        "p_findings": "Người giao xác nhận sai, cần cảnh báo theo hồ sơ thử nghiệm.", "p_heard_both": True,
    })
    assert read(admin, "account_sanctions", f"&case_id=eq.{cases[0]['id']}")[0]["user_id"] == holder["id"]


def test_lost_offer_validation_and_withdrawal(users):
    author, finder, _, _ = users
    lost = report(author, "LOST")
    args = {"p_report_id": lost, "p_evidence": "Tôi nhặt được ví màu nâu tại quầy tiếp nhận.", "p_lost_report_id": None, "p_request_id": str(uuid.uuid4())}
    rpc(author, "submit_claim", args, ok=False)
    rpc(finder, "submit_claim", dict(args, p_evidence="ngắn"), ok=False)
    rpc(finder, "submit_claim", dict(args, p_lost_report_id=report(finder, "LOST")), ok=False)
    c = rpc(finder, "submit_claim", args)
    assert rpc(finder, "submit_claim", args) == c
    rpc(author, "withdraw_claim", {"p_claim_id": c}, ok=False)
    rpc(finder, "withdraw_claim", {"p_claim_id": c})
    rpc(author, "decide_claim", {"p_claim_id": c, "p_approve": True}, ok=False)
    rpc(finder, "send_message", {"p_claim_id": c, "p_body": "Không được gửi nữa", "p_request_id": str(uuid.uuid4())}, ok=False)
    rpc(author, "archive_report", {"p_report_id": lost})
    rpc(finder, "submit_claim", dict(args, p_request_id=str(uuid.uuid4())), ok=False)


def test_opposite_direction_approvals_cannot_reserve_same_lost_report(users):
    loser, finder, *_ = users
    lost = report(loser, "LOST")
    found = report(finder, "FOUND")
    offer = claim(finder, lost)
    ownership = claim(loser, found, lost)

    def approve(pair):
        actor, c = pair
        return request("/rest/v1/rpc/decide_claim", actor["token"], "POST", {"p_claim_id": c, "p_approve": True}).is_success

    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        assert sum(pool.map(approve, ((loser, offer), (finder, ownership)))) == 1
    active = [c for c in read(loser, "claims") if c["id"] in (offer, ownership) and c["status"] == "approved"]
    assert len(active) == 1
    chosen = active[0]["id"]
    other = ownership if chosen == offer else offer
    meeting(users, chosen)
    assert rpc(finder, "complete_handover", {"p_claim_id": chosen}) is True
    assert read(loser, "claims", f"&id=eq.{other}")[0]["status"] == "rejected"
    rpc(finder if other == ownership else loser, "decide_claim", {"p_claim_id": other, "p_approve": True}, ok=False)
