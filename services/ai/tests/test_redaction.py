import base64
import io
import json
import shutil
import subprocess

import pytest
import zxingcpp
from fastapi.testclient import TestClient
from lostlink_ai.auth import Identity, identity
from lostlink_ai.main import app
from lostlink_ai.media import normalize_image
from lostlink_ai.redaction import inspect
from PIL import Image, ImageDraw, ImageFont


def demo_card():
    image = Image.new("RGB", (800, 420), (250, 250, 250))
    draw = ImageDraw.Draw(image)
    text = "MSSV: 123456789"
    font = ImageFont.load_default(size=35)
    draw.text((40, 150), text, fill="black", font=font)
    qr = zxingcpp.create_barcode("https://example.test/synthetic-only", zxingcpp.BarcodeFormat.QRCode)
    image.paste(Image.fromarray(zxingcpp.write_barcode_to_image(qr, scale=5)), (570, 100))
    output = io.BytesIO()
    image.save(output, "PNG")
    return output.getvalue()


def test_inspection_without_ocr_still_detects_qr(monkeypatch):
    def unavailable(*args, **kwargs):
        raise FileNotFoundError

    monkeypatch.setattr(subprocess, "run", unavailable)
    result = inspect(normalize_image(demo_card()))
    assert not result["ocr_available"]
    assert [region.kind for region in result["regions"]] == ["qr"]
    assert result["regions"][0].x > 0.65


@pytest.mark.skipif(shutil.which("tesseract") is None, reason="Local OCR binary is optional")
def test_real_ocr_detects_synthetic_id_but_does_not_return_text():
    result = inspect(normalize_image(demo_card()))
    assert result["ocr_available"]
    regions = [r for r in result["regions"] if r.kind == "text"]
    assert any(0.08 < r.x < 0.35 and 0.25 < r.y < 0.5 and r.x + r.w < 0.65 for r in regions)
    assert "123456789" not in repr(result)


def test_flattened_upload_bytes_no_longer_contain_qr_and_keep_other_pixels():
    client = TestClient(app)
    files = {"file": ("card.png", demo_card(), "image/png")}
    headers = client.post("/photo-privacy/inspect", files=files)
    assert headers.status_code == 401
    assert client.post("/photo-privacy/flatten", files=files, data={"masks": "{}"}).status_code == 401
    app.dependency_overrides[identity] = lambda: Identity("test", "test")
    try:
        scanned = client.post("/photo-privacy/inspect", files=files)
        assert scanned.headers["Cache-Control"] == "private, no-store"
        assert "synthetic-only" not in scanned.text
        assert "123456789" not in scanned.text
        qr = next(r for r in scanned.json()["regions"] if r["kind"] == "qr")
        manual = {"x": 0.04, "y": 0.34, "w": 0.48, "h": 0.15, "kind": "manual"}
        response = client.post(
            "/photo-privacy/flatten",
            files=files,
            data={"masks": json.dumps({"regions": [qr, manual]})},
        )
        assert response.status_code == 200
        assert response.headers["Cache-Control"] == "private, no-store"
        jpeg = base64.b64decode(response.json()["jpeg"])
        # /media uses the same normalization again before putting bytes in Storage.
        with Image.open(io.BytesIO(normalize_image(jpeg))) as published:
            assert not zxingcpp.read_barcodes(published)
            assert max(published.getpixel((150, 165))) < 45
            assert min(published.getpixel((30, 30))) > 220
        assert (
            client.post(
                "/photo-privacy/flatten",
                files=files,
                data={"masks": json.dumps({"regions": [{**manual, "w": 1}]})},
            ).status_code
            == 422
        )
    finally:
        app.dependency_overrides.pop(identity, None)
