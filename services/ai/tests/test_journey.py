from datetime import date

from lostlink_ai.journey import clean_story, extract, literal


def test_extracts_two_stops_and_object_without_guessing_date():
    story = "Sáng mình ghé quán cà phê ở Duy Tân, rồi tới trường. Đến trưa mới biết mất tai nghe."
    draft = extract(story, date(2026, 12, 13))
    assert draft == {
        "item": "tai nghe",
        "places": ["Duy Tân", "trường"],
        "day": "",
        "from_time": "05:00",
        "until_time": "14:00",
    }


def test_suggests_editable_window_only_when_day_is_known():
    draft = extract(
        "Hôm qua sáng mình ghé Duy Tân rồi tới trường. Đến trưa mới biết mất tai nghe.",
        date(2026, 12, 13),
    )
    assert (draft["day"], draft["from_time"], draft["until_time"]) == ("2026-12-12", "05:00", "14:00")
    assert extract("Hôm qua hoặc hôm kia mình mất ví.", date(2026, 12, 13))["day"] == ""


def test_model_strings_must_be_grounded_and_obvious_identifiers_are_removed():
    story = clean_story("Ghé Duy Tân. Điện thoại 0912 345 678. Email demo@example.test")
    assert literal("duy tân", story) == "Duy Tân"
    assert literal("Sân bay quốc tế", story) == ""
    assert literal("0912 345 678", story) == ""
    assert "demo@example.test" not in story


def test_interpret_calls_configured_model_but_drops_ungrounded_output(monkeypatch):
    from types import SimpleNamespace

    from fastapi.testclient import TestClient
    from lostlink_ai import journey
    from lostlink_ai.auth import Identity, identity
    from lostlink_ai.main import app

    monkeypatch.setattr(
        journey,
        "settings",
        lambda: SimpleNamespace(
            journey_llm_url="https://example.test/chat/completions",
            journey_llm_model="fake-llm",
            journey_llm_api_key="",
        ),
    )

    class Provider:
        def __init__(self, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            pass

        async def post(self, url, *, headers, json):
            assert "0912345678" not in json["messages"][-1]["content"]
            return SimpleNamespace(
                raise_for_status=lambda: None,
                json=lambda: {
                    "choices": [
                        {
                            "message": {
                                "content": '{"item":"tai nghe","places":["Duy Tân","Sân bay không được nhắc"]}',
                            }
                        }
                    ]
                },
            )

    with TestClient(app) as client:
        payload = {"story": "Ghé Duy Tân rồi mất tai nghe. 0912345678", "reference_date": "2026-12-13"}
        assert client.post("/journey/interpret", json=payload).status_code == 401
        app.dependency_overrides[identity] = lambda: Identity("test", "test")
        monkeypatch.setattr(journey.httpx, "AsyncClient", Provider)
        try:
            result = client.post("/journey/interpret", json=payload).json()
            assert result["source"] == "llm"
            assert result["places"] == ["Duy Tân"]
            assert result["item"] == "tai nghe"
        finally:
            app.dependency_overrides.pop(identity, None)


def test_explicit_date_and_driving_through_are_kept_without_a_fake_time_stop():
    draft = extract(
        "Tối 11/12/2026 mình ghé Duy Tân. Sau đó mình chạy qua Nguyễn Hữu Thọ ăn tối."
        " Đến khoảng 9 giờ về nhà mình mới phát hiện mất cục sạc dự phòng màu đen.",
        date(2026, 12, 14),
    )
    assert draft["places"] == ["Duy Tân", "Nguyễn Hữu Thọ"]
    assert draft["day"] == "2026-12-11"
    assert draft["item"] == "sạc dự phòng"
