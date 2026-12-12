"""Google Maps pins share the appointment's permissions and retry semantics."""

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from test_workflow import approved, claim, pytestmark, read, report, rpc, users

__all__ = ["users", "pytestmark"]


def proposal(c, url=None):
    return {
        "p_claim_id": c,
        "p_place": "Quầy tiếp nhận thư viện Đà Nẵng",
        "p_scheduled_at": (datetime.now(UTC) + timedelta(days=1)).isoformat(),
        "p_request_id": str(uuid.uuid4()),
        "p_maps_url": url,
    }


def test_pin_private_retry_safe_and_reschedulable(users):
    owner, recipient, outsider, admin = users
    _, _, c = approved(users)
    args = proposal(c, " https://maps.app.goo.gl/DemoPin123 ")
    m = rpc(owner, "propose_meeting", args)
    assert rpc(owner, "propose_meeting", args) == m
    for actor in (owner, recipient):
        rows = read(actor, "meetings", f"&claim_id=eq.{c}")
        assert len(rows) == 1 and rows[0]["maps_url"] == args["p_maps_url"].strip()
    for actor in (outsider, admin):
        assert read(actor, "meetings", f"&claim_id=eq.{c}") == []
        rpc(actor, "propose_meeting", proposal(c, "https://maps.app.goo.gl/Other"), ok=False)
    rpc(recipient, "answer_meeting", {"p_meeting_id": m, "p_accept": True})
    new = rpc(recipient, "propose_meeting", proposal(c, "https://www.google.com/maps?q=16.047,108.206"))
    assert new != m
    rows = {r["id"]: r for r in read(owner, "meetings", f"&claim_id=eq.{c}")}
    assert rows[m]["status"] == "cancelled"
    assert rows[new]["status"] == "proposed"
    assert rows[new]["maps_url"] == "https://www.google.com/maps?q=16.047,108.206"


def test_address_only_old_client_and_clear_pin(users):
    owner, recipient, *_ = users
    _, _, c = approved(users)
    args = proposal(c)
    del args["p_maps_url"]
    m = rpc(owner, "propose_meeting", args)
    assert read(recipient, "meetings", f"&id=eq.{m}")[0]["maps_url"] is None
    for url in ("https://maps.app.goo.gl/DemoPin123", "  "):
        m = rpc(owner, "propose_meeting", proposal(c, url))
    assert read(recipient, "meetings", f"&id=eq.{m}")[0]["maps_url"] is None


@pytest.mark.parametrize("url", [
    "javascript:alert(1)", "http://maps.app.goo.gl/Pin", "https://evil.test/maps",
    "https://www.google.com.evil.test/maps", "https://maps.app.goo.gl@evil.test/pin",
    "https://www.google.com/search?q=maps", "https://goo.gl/Unknown",
    "https://maps.app.goo.gl/Pin\nunsafe", "https://maps.app.goo.gl/Pin\\unsafe",
    "https://maps.app.goo.gl/" + "a" * 2048,
])
def test_unsafe_links_rejected_without_cancelling_current_meeting(users, url):
    owner, *_ = users
    _, _, c = approved(users)
    m = rpc(owner, "propose_meeting", proposal(c))
    rpc(owner, "propose_meeting", proposal(c, url), ok=False)
    rows = read(owner, "meetings", f"&claim_id=eq.{c}")
    assert len(rows) == 1 and rows[0]["id"] == m and rows[0]["status"] == "proposed"


@pytest.mark.parametrize("url", [
    "https://maps.app.goo.gl/Abc123?g_st=ic",
    "https://goo.gl/maps/Abc123", "https://www.google.com/maps/place/Da+Nang/",
    "https://google.com/maps?q=16.047,108.206", "https://maps.google.com/?q=Da+Nang",
    "https://www.google.com.vn/maps/@16.047,108.206,17z",
])
def test_google_share_link_formats(users, url):
    owner, recipient, *_ = users
    _, _, c = approved(users)
    m = rpc(owner, "propose_meeting", proposal(c, url))
    assert read(recipient, "meetings", f"&id=eq.{m}")[0]["maps_url"] == url


def test_pin_requires_approved_connection(users):
    owner, recipient, *_ = users
    c = claim(recipient, report(owner))
    for actor in (owner, recipient):
        rpc(actor, "propose_meeting", proposal(c, "https://maps.app.goo.gl/Pin"), ok=False)
