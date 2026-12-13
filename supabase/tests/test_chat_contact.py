"""Contact offers use explicit consent and never publish the contact value."""

import uuid

from test_workflow import approved, claim, meeting, pytestmark, read, report, request, rpc, users

__all__ = ["pytestmark", "users"]


def proposal(c, value="handover@example.test", kind="email"):
    return {
        "p_claim_id": c,
        "p_kind": kind,
        "p_value": value,
        "p_request_id": str(uuid.uuid4()),
    }


def answer(who, offer, action, ok=True):
    return rpc(who, "answer_claim_contact", {"p_proposal_id": offer, "p_action": action}, ok=ok)


def contacts(who, c):
    return {p["id"]: p for p in rpc(who, "list_claim_contacts", {"p_claim_id": c})}


def test_contact_requires_recipient_consent_and_is_revocable(users):
    owner, recipient, outsider, admin = users
    _, _, c = approved(users)
    args = proposal(c, "+1 (202) 555-0142", "phone")
    m = rpc(owner, "propose_claim_contact", args)
    assert rpc(owner, "propose_claim_contact", args) == m
    assert contacts(owner, c)[m]["value"] == "+12025550142"
    assert contacts(recipient, c)[m]["value"] is None
    assert "value" not in read(recipient, "claim_contact_proposals", f"&id=eq.{m}")[0]
    assert not request(f"/rest/v1/claim_contact_details?proposal_id=eq.{m}", recipient["token"]).is_success
    assert not request("/rest/v1/rpc/list_claim_contacts", method="POST", body={"p_claim_id": c}).is_success
    for nonparty in (outsider, admin):
        assert contacts(nonparty, c) == {}
        assert read(nonparty, "claim_contact_proposals", f"&id=eq.{m}") == []
        rpc(nonparty, "propose_claim_contact", proposal(c), ok=False)
        answer(nonparty, m, "accept", ok=False)
    assert all("555" not in n["title"] for n in read(recipient, "notifications", f"&claim_id=eq.{c}"))

    answer(owner, m, "accept", ok=False)
    answer(recipient, m, "revoke", ok=False)
    rpc(owner, "propose_claim_contact", proposal(c), ok=False)
    answer(recipient, m, "accept")
    answer(recipient, m, "accept")
    assert contacts(recipient, c)[m]["value"] == "+12025550142"
    answer(owner, m, "revoke")
    for participant in (owner, recipient):
        assert contacts(participant, c)[m]["status"] == "revoked"
        assert contacts(participant, c)[m]["value"] is None
    answer(recipient, m, "accept", ok=False)
    assert rpc(owner, "propose_claim_contact", args) == m
    assert contacts(owner, c)[m]["value"] is None


def test_pending_claim_invalid_value_and_decline_share_no_details(users):
    owner, recipient, *_ = users
    c = claim(recipient, report(owner))
    rpc(owner, "propose_claim_contact", proposal(c), ok=False)
    rpc(owner, "decide_claim", {"p_claim_id": c, "p_approve": True})
    rpc(owner, "propose_claim_contact", proposal(c, "not-an-email"), ok=False)
    rpc(recipient, "propose_claim_contact", proposal(c, "12345678 ext 123", "phone"), ok=False)
    m = rpc(recipient, "propose_claim_contact", proposal(c))
    answer(owner, m, "decline")
    for participant in (recipient, owner):
        assert contacts(participant, c)[m]["status"] == "declined"
        assert contacts(participant, c)[m]["value"] is None
    answer(owner, m, "accept", ok=False)
    assert rpc(recipient, "propose_claim_contact", proposal(c)) != m


def test_completion_closes_both_participants_contact_offers(users):
    owner, recipient, *_ = users
    _, _, c = approved(users)
    m = rpc(owner, "propose_claim_contact", proposal(c))
    reverse = rpc(recipient, "propose_claim_contact", proposal(c, "reverse@example.test"))
    answer(recipient, m, "accept")
    assert contacts(recipient, c)[m]["value"] == "handover@example.test"
    meeting(users, c)
    rpc(owner, "complete_handover", {"p_claim_id": c})
    for participant in (owner, recipient):
        current = contacts(participant, c)
        assert {current[m]["status"], current[reverse]["status"]} == {"revoked"}
        assert current[m]["value"] is None and current[reverse]["value"] is None
        rpc(participant, "propose_claim_contact", proposal(c), ok=False)
