"""Reviewed sanctions, scoped records, and appeals including suspended identities."""
import concurrent.futures
import uuid
from datetime import datetime

import psycopg
import pytest
from test_handover import complete
from test_workflow import DB, approved, claim, meeting, pytestmark, read, report, request, rpc, users

__all__ = ["users", "pytestmark"]


@pytest.fixture(autouse=True)
def release_test_sanctions(users):
    yield
    with psycopg.connect(DB) as db:
        db.execute("update account_sanctions set revoked_at=coalesce(revoked_at,now()) where user_id=any(%s::uuid[])", ([u["id"] for u in users],))
        db.execute("update profiles set suspended=false where id=any(%s::uuid[])", ([u["id"] for u in users],))


def open_case(users, completed=False):
    owner, recipient, _, admin = users
    found, lost, c = approved(users)
    meeting(users, c)
    if completed:
        assert complete(owner, c)
    rpc(owner, "dispute_claim", {"p_claim_id": c, "p_reason": "Cần xem xét hành vi khi bàn giao đồ theo lịch hẹn."})
    case_id = read(admin, "abuse_reports", f"&claim_id=eq.{c}&resolved=eq.false")[0]["id"]
    return found, lost, c, case_id


def respond(case_id, *parties):
    for party in parties:
        rpc(party, "submit_case_statement", {
            "p_case_id": case_id,
            "p_body": "Tôi cung cấp giải trình và đề nghị xem lại sự việc.",
        })


def review(admin, case_id, target, action="claim_restriction", resolution="reopen", **extra):
    args = {"p_case_id": case_id, "p_resolution": resolution, "p_target": target,
            "p_action": action, "p_reason": "Đã xác minh vi phạm quy định phối hợp bàn giao.",
            "p_findings": "Đã xem hồ sơ và trao đổi với cả hai bên trước quyết định.", "p_heard_both": True}
    args.update(extra)
    return rpc(admin, "review_case", args)


def test_report_does_not_punish_and_records_are_scoped(users):
    owner, recipient, outsider, admin = users
    _, _, c, case_id = open_case(users)
    assert rpc(recipient, "is_active")
    assert read(recipient, "account_sanctions") == []
    for user in (owner, recipient, admin):
        record = rpc(user, "case_record", {"p_case_id": case_id})
        assert len(record["participants"]) == 2
        assert record["case"]["subject_id"] == recipient["id"]
        assert "claim_evidence" not in record and "messages" not in record
        assert "code_hash" not in str(record) and "salt" not in str(record)
        assert record["meetings"][0]["status"] == "accepted"
        if user == admin:
            assert "place" not in record["meetings"][0]
            assert "maps_url" not in record["meetings"][0]
        else:
            assert record["meetings"][0]["place"] == "Quầy lễ tân trường học"
    rpc(outsider, "case_record", {"p_case_id": case_id}, ok=False)
    rpc(outsider, "case_record", {"p_case_id": str(uuid.uuid4())}, ok=False)
    assert not request("/rest/v1/rpc/case_record", method="POST", body={"p_case_id": case_id}).is_success
    assert read(admin, "claim_evidence", f"&claim_id=eq.{c}") == []
    assert read(admin, "messages", f"&claim_id=eq.{c}") == []
    assert read(admin, "meetings", f"&claim_id=eq.{c}") == []


def test_post_moderation_requires_uninvolved_admin_and_audits_once(users):
    author, reporter, outsider, admin = users
    post_id = report(author)
    case_id = rpc(reporter, "report_abuse", {"p_report_id": post_id, "p_reason": "Tin đăng có nội dung cần kiểm tra lại."})
    args = {"p_action": "resolve_abuse_hide", "p_target": case_id, "p_note": "Đã kiểm tra và xác nhận nội dung không phù hợp."}
    rpc(outsider, "admin_action", args, ok=False)
    involved = [author["id"], reporter["id"]]
    with psycopg.connect(DB) as db:
        db.execute("insert into admins(user_id) select unnest(%s::uuid[])", (involved,))
    try:
        for actor in (author, reporter):
            rpc(actor, "admin_action", args, ok=False)
    finally:
        with psycopg.connect(DB) as db:
            db.execute("delete from admins where user_id=any(%s::uuid[])", (involved,))
    assert not read(reporter, "abuse_reports", f"&id=eq.{case_id}")[0]["resolved"]
    assert not read(outsider, "reports", f"&id=eq.{post_id}")[0]["hidden"]
    keep_case = rpc(outsider, "report_abuse", {"p_report_id": post_id, "p_reason": "Báo cáo riêng chưa đủ căn cứ kết luận."})
    rpc(admin, "admin_action", {**args, "p_action": "resolve_abuse", "p_target": keep_case})
    assert read(outsider, "abuse_reports", f"&id=eq.{keep_case}")[0]["resolved"]
    assert not read(outsider, "reports", f"&id=eq.{post_id}")[0]["hidden"]
    rpc(admin, "admin_action", args)
    rpc(admin, "admin_action", args, ok=False)
    assert read(outsider, "reports", f"&id=eq.{post_id}") == []
    reporter_case = read(reporter, "abuse_reports", f"&id=eq.{case_id}")[0]
    assert reporter_case["resolved"] and reporter_case["decision_reason"] is None
    assert len(read(admin, "audit_log", f"&target=eq.{post_id}&action=eq.hide")) == 1
    audit, = read(admin, "audit_log", f"&target=eq.{case_id}&action=eq.resolve_abuse_hide")
    assert audit["note"] == args["p_note"]
    assert read(reporter, "audit_log", f"&target=eq.{case_id}") == []
    assert read(outsider, "audit_log", f"&target=eq.{case_id}") == []


def test_post_visibility_notifies_only_owner_once_per_change(users):
    author, reporter, outsider, admin = users
    post_id = report(author)
    query = f"&report_id=eq.{post_id}"
    args = {"p_target": post_id, "p_note": "Ghi chú nội bộ dùng cho nhật ký quản trị."}
    owner_message = "Vui lòng xóa thông tin cá nhân khỏi nội dung tin."
    hide = {**args, "p_action": "hide", "p_owner_message": owner_message}
    rpc(outsider, "admin_action", hide, ok=False)
    rpc(admin, "admin_action", {**hide, "p_owner_message": "   "}, ok=False)
    case = rpc(reporter, "report_abuse", {
        "p_report_id": post_id, "p_reason": "Tin có thông tin cần được kiểm tra.",
    })
    assert read(author, "notifications", query) == []
    rpc(admin, "admin_action", hide)
    rpc(admin, "admin_action", hide, ok=False)
    rpc(admin, "admin_action", {**hide, "p_action": "resolve_abuse_hide", "p_target": case})
    notification, = read(author, "notifications", query)
    assert notification["title"].endswith("đã bị ẩn")
    assert notification["body"] == owner_message
    assert notification["claim_id"] is None and not notification["is_read"]
    assert all(read(actor, "notifications", query) == [] for actor in (reporter, outsider, admin))
    rpc(author, "mark_notification", {"p_id": notification["id"]})
    assert read(author, "notifications", query)[0]["is_read"]
    rpc(admin, "admin_action", {**args, "p_action": "unhide"})
    rpc(admin, "admin_action", {**args, "p_action": "unhide"}, ok=False)
    restored, = [n for n in read(author, "notifications", query) if n["id"] != notification["id"]]
    assert restored["title"].endswith("đã được bỏ ẩn") and restored["body"] is None


def test_statements_both_parties_only_and_no_silent_edit_after_decision(users):
    owner, recipient, outsider, admin = users
    _, _, _, case_id = open_case(users)
    args = {"p_case_id": case_id, "p_body": "Tôi cung cấp giải trình và đề nghị xem lại sự việc."}
    rpc(owner, "submit_case_statement", args)
    rpc(recipient, "submit_case_statement", args)
    for denied in (outsider, admin):
        rpc(denied, "submit_case_statement", args, ok=False)
    assert len(rpc(admin, "case_record", {"p_case_id": case_id})["statements"]) == 2
    review(admin, case_id, recipient["id"], "none")
    rpc(recipient, "submit_case_statement", args, ok=False)


def test_review_requires_evidence_attestation_target_and_admin(users):
    owner, recipient, outsider, admin = users
    _, _, _, case_id = open_case(users)
    base = {"p_case_id": case_id, "p_resolution": "reopen", "p_target": recipient["id"], "p_action": "suspension", "p_reason": "Lý do quyết định được lưu để xem xét.", "p_findings": "Căn cứ xác minh được lưu trong hồ sơ.", "p_heard_both": True}
    for actor in (owner, recipient, outsider):
        rpc(actor, "review_case", base, ok=False)
    respond(case_id, owner, recipient)
    for override in ({"p_heard_both": False}, {"p_heard_both": None}, {"p_reason": ""}, {"p_findings": ""}, {"p_target": outsider["id"]}, {"p_target": admin["id"]}, {"p_resolution": None}, {"p_action": None}):
        rpc(admin, "review_case", {**base, **override}, ok=False)
    assert read(admin, "account_sanctions", f"&case_id=eq.{case_id}") == []
    # Legacy endpoint cannot bypass the reviewed-case requirement.
    for action, target in (("suspend", recipient["id"]), ("resolve_reopen", base["p_case_id"]), ("resolve_abuse", case_id)):
        rpc(admin, "admin_action", {"p_action": action, "p_target": target, "p_note": "Không được bỏ qua quy trình xét hồ sơ."}, ok=False)


def test_claim_restriction_server_enforced_and_revocable(users):
    owner, recipient, _, admin = users
    _, _, c, case_id = open_case(users)
    respond(case_id, owner, recipient)
    review(admin, case_id, recipient["id"])
    assert rpc(recipient, "is_active")  # Restriction preserves coordination.
    assert read(recipient, "claims", f"&id=eq.{c}")[0]["status"] == "approved"
    rid = report(owner)
    args = {"p_report_id": rid, "p_evidence": "Bằng chứng đủ dài cho yêu cầu mới.", "p_lost_report_id": None, "p_request_id": str(uuid.uuid4())}
    rpc(recipient, "submit_claim", args, ok=False)
    s = read(admin, "account_sanctions", f"&case_id=eq.{case_id}")[0]
    assert s["expires_at"]
    assert rpc(recipient, "my_accountability")["sanctions"][0]["effective"]
    rpc(admin, "resolve_sanction_appeal", {"p_sanction_id": s["id"], "p_revoke": True, "p_reason": "Đã xác minh bổ sung và thu hồi quyết định cũ."})
    assert rpc(recipient, "submit_claim", args)
    assert read(admin, "audit_log", f"&target=eq.{s['id']}&action=eq.revoke_sanction")


def test_suspension_keeps_case_and_appeal_available(users):
    owner, recipient, outsider, admin = users
    _, _, _, case_id = open_case(users)
    respond(case_id, owner, recipient)
    review(admin, case_id, recipient["id"], "suspension")
    assert not rpc(recipient, "is_active")
    assert read(recipient, "reports") == []
    rpc(recipient, "send_message", {"p_claim_id": read(admin, "abuse_reports", f"&id=eq.{case_id}")[0]["claim_id"], "p_body": "bypass", "p_request_id": str(uuid.uuid4())}, ok=False)
    mine = rpc(recipient, "my_accountability")
    assert mine["suspended"] and mine["display_name"]
    assert rpc(recipient, "case_record", {"p_case_id": case_id})
    s = mine["sanctions"][0]
    appeal = {"p_sanction_id": s["id"], "p_body": "Đề nghị xem xét lại căn cứ và cho tôi giải trình bổ sung."}
    rpc(outsider, "appeal_sanction", appeal, ok=False)
    rpc(recipient, "appeal_sanction", appeal)
    rpc(recipient, "appeal_sanction", appeal)
    assert read(admin, "account_sanctions", f"&id=eq.{s['id']}")[0]["appeal_status"] == "pending"
    rpc(admin, "resolve_sanction_appeal", {"p_sanction_id": s["id"], "p_revoke": False, "p_reason": "Đã xem giải trình bổ sung và giữ nguyên quyết định."})
    assert rpc(recipient, "my_accountability")["sanctions"][0]["appeal_status"] == "upheld"
    rpc(recipient, "appeal_sanction", appeal, ok=False)
    rpc(admin, "resolve_sanction_appeal", {"p_sanction_id": s["id"], "p_revoke": True, "p_reason": "Có bằng chứng mới, thu hồi quyết định đã áp dụng."})
    assert rpc(recipient, "is_active")


def test_warning_and_expiry_have_no_extra_automatic_punishment(users):
    owner, recipient, _, admin = users
    _, _, _, case_id = open_case(users)
    respond(case_id, owner, recipient)
    review(admin, case_id, recipient["id"], "warning")
    assert claim(recipient, report(owner))
    _, _, _, case2 = open_case(users)
    respond(case2, owner, recipient)
    review(admin, case2, recipient["id"], "suspension")
    assert not rpc(recipient, "is_active")
    with psycopg.connect(DB) as db:
        db.execute("update account_sanctions set expires_at=now()-interval '1 minute' where case_id=%s", (case2,))
    assert rpc(recipient, "is_active")
    assert claim(recipient, report(owner))


def test_completed_case_close_preserves_return_and_reopen_is_explicit(users):
    owner, recipient, _, admin = users
    found, lost, c, case_id = open_case(users, completed=True)
    respond(case_id, owner, recipient)
    review(admin, case_id, recipient["id"], "none", "close_confirmed")
    assert rpc(admin, "case_record", {"p_case_id": case_id})["case"]["handover_finding"] == "confirmed"
    assert not read(owner, "reports", f"&id=eq.{found}")[0]["return_unverified"]
    assert read(owner, "claims", f"&id=eq.{c}")[0]["handover_review_state"] == "confirmed"
    assert read(owner, "reports", f"&id=eq.{found}")[0]["status"] == "returned"
    rpc(recipient, "dispute_claim", {"p_claim_id": c, "p_reason": "Có thông tin mới cần mở lại việc bàn giao để kiểm tra."})
    case2 = read(admin, "abuse_reports", f"&claim_id=eq.{c}&resolved=eq.false")[0]["id"]
    respond(case2, owner, recipient)
    review(admin, case2, recipient["id"], "none", "reopen")
    assert read(owner, "claims", f"&id=eq.{c}")[0]["status"] == "approved"
    assert read(owner, "reports", f"&id=eq.{found}")[0]["status"] == "open"
    assert read(recipient, "reports", f"&id=eq.{lost}")[0]["status"] == "open"
    assert rpc(recipient, "handover_status", {"p_claim_id": c}) is None


def test_concurrent_review_applies_only_once_and_audits(users):
    owner, recipient, _, admin = users
    _, _, _, case_id = open_case(users)
    respond(case_id, owner, recipient)
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        list(pool.map(lambda _: review(admin, case_id, recipient["id"], "warning"), range(2)))
    assert len(read(admin, "account_sanctions", f"&case_id=eq.{case_id}")) == 1
    assert len(read(admin, "audit_log", f"&target=eq.{case_id}&action=eq.review_case")) == 1


def test_involved_admin_cannot_judge_and_legacy_suspended_can_appeal(users):
    owner, recipient, _, admin = users
    _, _, _, case_id = open_case(users)
    with psycopg.connect(DB) as db:
        db.execute("insert into admins(user_id) values(%s)", (owner["id"],))
    respond(case_id, owner, recipient)
    try:
        rpc(owner, "review_case", {"p_case_id": case_id, "p_resolution": "close_unverified", "p_target": recipient["id"], "p_action": "warning", "p_reason": "Không được tự xét vụ việc có liên quan.", "p_findings": "Đã đọc thông tin của cả hai phía.", "p_heard_both": True}, ok=False)
    finally:
        with psycopg.connect(DB) as db:
            db.execute("delete from admins where user_id=%s", (owner["id"],))
    review(admin, case_id, recipient["id"], "warning")
    with psycopg.connect(DB) as db:
        db.execute("update profiles set suspended=true where id=%s", (recipient["id"],))
    assert rpc(recipient, "my_accountability")["suspended"]
    assert rpc(recipient, "case_record", {"p_case_id": case_id})
    sanction = rpc(recipient, "my_accountability")["sanctions"][0]
    rpc(recipient, "appeal_sanction", {"p_sanction_id": sanction["id"], "p_body": "Tôi cần giải trình dù tài khoản đang bị khóa cũ."})


def test_expired_case_can_close_unverified_without_releasing_inventory(users):
    owner, recipient, outsider, admin = users
    found, lost, c, case_id = open_case(users, completed=True)
    record = rpc(admin, "case_record", {"p_case_id": case_id})["case"]
    delta = datetime.fromisoformat(record["response_due_at"]) - datetime.fromisoformat(record["created_at"])
    assert 172799 < delta.total_seconds() < 172801
    for party in (owner, recipient):
        notes = read(party, "notifications", f"&claim_id=eq.{c}")
        assert sum("48 giờ" in n["title"] for n in notes) == 1
    assert read(recipient, "claims", f"&id=eq.{c}")[0]["handover_review_state"] == "pending"
    respond(case_id, owner)
    args = {"p_case_id": case_id, "p_resolution": "close_unverified", "p_target": None,
            "p_action": "none", "p_reason": "Không đủ căn cứ để xác minh việc bàn giao.",
            "p_findings": "Một bên đã giải trình và đã đối chiếu thông tin lịch hẹn.", "p_heard_both": False}
    blocked = rpc(admin, "review_case", args, ok=False)
    assert "48 giờ" in blocked.text
    rpc(owner, "dispute_claim", {"p_claim_id": c, "p_reason": "Nội dung bổ sung vào báo cáo hiện có."})
    assert rpc(admin, "case_record", {"p_case_id": case_id})["case"]["response_due_at"] == record["response_due_at"]
    with psycopg.connect(DB) as db:
        db.execute("update public.abuse_reports set response_due_at=now()-interval '1 second' where id=%s", (case_id,))
    late = rpc(recipient, "submit_case_statement", {"p_case_id": case_id, "p_body": "Giải trình sau khi hết hạn."}, ok=False)
    assert "hết hạn" in late.text
    rpc(admin, "review_case", {**args, "p_resolution": "close"}, ok=False)
    rpc(admin, "review_case", args)
    closed = rpc(recipient, "case_record", {"p_case_id": case_id})["case"]
    assert closed["resolved"] and closed["handover_finding"] == "unverified"
    claim_row = read(recipient, "claims", f"&id=eq.{c}")[0]
    assert claim_row["status"] == "completed" and claim_row["handover_review_state"] == "unverified"
    for rid in (found, lost):
        post = read(outsider, "reports", f"&id=eq.{rid}")[0]
        assert post["status"] == "returned" and post["return_unverified"]
    assert read(admin, "account_sanctions", f"&case_id=eq.{case_id}") == []
    assert read(outsider, "claims", f"&id=eq.{c}") == []
