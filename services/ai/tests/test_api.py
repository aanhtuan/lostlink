from fastapi.testclient import TestClient

from lostlink_ai.main import app

client = TestClient(app)


def test_health():
    assert client.get("/health").json()["status"] == "ok"


def test_auth_required():
    assert client.post("/search", data={"text": "ví"}).status_code == 401
    assert client.post("/analyze-photo", files={"photo": ("a.jpg", b"x", "image/jpeg")}).status_code == 401
    assert client.post("/media", files={"file": ("a.jpg", b"x", "image/jpeg")}).status_code == 401


def test_worker_route_protected():
    assert (
        client.get(
            "/internal/report-photo/00000000-0000-0000-0000-000000000000/00000000-0000-0000-0000-000000000000"
        ).status_code
        == 403
    )


def test_ai_outage_is_explicit(monkeypatch):
    import io

    from PIL import Image

    import lostlink_ai.main as main
    from lostlink_ai.auth import Identity, identity

    app.dependency_overrides[identity] = lambda: Identity("test", "test")

    def unavailable():
        raise RuntimeError("test outage")

    monkeypatch.setattr(main, "embedder", unavailable)
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), (120, 80, 40)).save(buf, format="JPEG")
    try:
        assert client.post("/search", data={"text": "Ví màu nâu"}).status_code == 503
        assert client.post("/search", data={"text": ""}).status_code == 422
        assert (
            client.post("/analyze-photo", files={"photo": ("a.jpg", buf.getvalue(), "image/jpeg")}).status_code
            == 503
        )
    finally:
        app.dependency_overrides.clear()


def test_analyze_photo_returns_suggestions(monkeypatch):
    import io

    from PIL import Image

    import lostlink_ai.main as main
    from lostlink_ai.auth import Identity, identity

    app.dependency_overrides[identity] = lambda: Identity("test", "test")

    class FakeModel:
        def analyze_photo(self, raw: bytes):
            assert len(raw) > 0
            return {
                "suggested_category": "bags",
                "suggested_tags": ["Ví / bóp", "Màu nâu"],
                "sensitive_document": False,
                "quality_notice": None,
                "notice": "Gợi ý tự động từ ảnh, bạn có thể chỉnh lại trước khi lưu.",
            }

    monkeypatch.setattr(main, "embedder", lambda: FakeModel())
    buf = io.BytesIO()
    Image.new("RGB", (320, 240), (110, 70, 40)).save(buf, format="JPEG")
    try:
        res = client.post("/analyze-photo", files={"photo": ("wallet.jpg", buf.getvalue(), "image/jpeg")})
        assert res.status_code == 200
        body = res.json()
        assert body["suggested_category"] == "bags"
        assert "Ví / bóp" in body["suggested_tags"]
        assert body["sensitive_document"] is False
    finally:
        app.dependency_overrides.clear()
