import io

import pytest
from lostlink_ai.media import MAX_BYTES, normalize_image
from PIL import Image


def test_sanitize_removes_exif():
    image = Image.new("RGB", (2200, 1700), "blue")
    exif = Image.Exif()
    exif[270] = "private metadata"
    data = io.BytesIO()
    image.save(data, "JPEG", exif=exif)
    result = Image.open(io.BytesIO(normalize_image(data.getvalue())))
    assert max(result.size) <= 1600
    assert not result.getexif()
    assert result.format == "JPEG"


@pytest.mark.parametrize("data", [b"not an image", b"", b"x" * (MAX_BYTES + 1)])
def test_bad_image(data):
    with pytest.raises(ValueError):
        normalize_image(data)
