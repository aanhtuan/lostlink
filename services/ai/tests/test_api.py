from fastapi.testclient import TestClient
from lostlink_ai.main import app

client = TestClient(app)


def test_health():
    assert client.get("/health").json()["status"] == "ok"


def test_auth_required():
    assert client.post("/search", data={"text": "ví"}).status_code == 401
    assert client.post("/media", files={"file": ("a.jpg", b"x", "image/jpeg")}).status_code == 401


def test_worker_route_protected():
    assert (
        client.get(
            "/internal/report-photo/00000000-0000-0000-0000-000000000000/00000000-0000-0000-0000-000000000000"
        ).status_code
        == 403
    )


def test_ai_outage_is_explicit(monkeypatch):
    import lostlink_ai.main as main
    from lostlink_ai.auth import Identity, identity

    app.dependency_overrides[identity] = lambda: Identity("test", "test")

    def unavailable():
        raise RuntimeError("test outage")

    monkeypatch.setattr(main, "embedder", unavailable)
    try:
        assert client.post("/search", data={"text": "Ví màu nâu"}).status_code == 503
        assert client.post("/search", data={"text": ""}).status_code == 422
    finally:
        app.dependency_overrides.clear()
