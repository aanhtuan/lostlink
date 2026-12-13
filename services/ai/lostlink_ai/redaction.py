"""Suggest regions without returning recognized text; bake opaque masks into new pixels."""

import csv
import io
import math
import os
import re
import subprocess
import unicodedata
from collections import defaultdict
from typing import Literal

import zxingcpp
from PIL import Image, ImageDraw
from pydantic import BaseModel, Field, model_validator

MAX_REGIONS = 24


class Region(BaseModel):
    x: float = Field(ge=0, lt=1)
    y: float = Field(ge=0, lt=1)
    w: float = Field(gt=0, le=1)
    h: float = Field(gt=0, le=1)
    kind: Literal["qr", "text", "manual"] = "manual"

    @model_validator(mode="after")
    def inside_image(self):
        if self.x + self.w > 1.000001 or self.y + self.h > 1.000001:
            raise ValueError("Vùng che phải nằm trong ảnh")
        return self


class Masks(BaseModel):
    regions: list[Region] = Field(min_length=1, max_length=MAX_REGIONS)


def bounds(region: Region, size: tuple[int, int]) -> tuple[int, int, int, int]:
    w, h = size
    return (
        math.floor(region.x * w),
        math.floor(region.y * h),
        min(w, math.ceil((region.x + region.w) * w)),
        min(h, math.ceil((region.y + region.h) * h)),
    )


def region_from_pixels(box, size, kind) -> Region:
    x, y, right, bottom = box
    width, height = size
    pad = max(4, round(min(size) * 0.008))
    left, top = max(0, x - pad), max(0, y - pad)
    right, bottom = min(width, right + pad), min(height, bottom + pad)
    return Region(
        x=left / width, y=top / height, w=(right - left) / width, h=(bottom - top) / height, kind=kind
    )


def flatten(raw: bytes, regions: list[Region]) -> bytes:
    with Image.open(io.BytesIO(raw)) as image:
        image = image.convert("RGB")
        draw = ImageDraw.Draw(image)
        for region in regions:
            x, y, right, bottom = bounds(region, image.size)
            draw.rectangle((x, y, right - 1, bottom - 1), fill=(12, 17, 27))
        output = io.BytesIO()
        image.save(output, "JPEG", quality=90, optimize=True)
        return output.getvalue()


def fold(text: str) -> str:
    return "".join(
        c for c in unicodedata.normalize("NFD", text.casefold()) if not unicodedata.combining(c)
    ).replace("đ", "d")


LABEL = re.compile(
    r"\b(?:mssv|msv|cccd|cmnd|can cuoc|ma (?:so )?(?:sinh vien|the|nv|sv)|student\s*id|id\s*no)\b"
    r"[\s:#.\-]*([\w-]{4,})"
)
PRIVATE = re.compile(r"\b(?:[a-z]{1,4}[- ]?)?\d(?:[ .-]*\d){6,}\b|[\w.+-]+@[\w.-]+\.[a-z]{2,}")


def text_regions(tsv: str, size: tuple[int, int]) -> list[Region]:
    lines = defaultdict(list)
    for row in csv.DictReader(io.StringIO(tsv), delimiter="\t", quoting=csv.QUOTE_NONE):
        try:
            word = row["text"].strip()
            left, top, width, height = (int(row[k]) for k in ("left", "top", "width", "height"))
            if word and width > 0 and height > 0 and 0 <= left < size[0] and 0 <= top < size[1]:
                key = tuple(row[k] for k in ("page_num", "block_num", "par_num", "line_num"))
                lines[key].append((fold(word), left, top, left + width, top + height))
        except (KeyError, ValueError, AttributeError):
            continue
    regions = []
    for words in lines.values():
        text = " ".join(word[0] for word in words)
        spans = [m.span(1) for m in LABEL.finditer(text) if any(c.isdigit() for c in m[1])]
        spans.extend(m.span() for m in PRIVATE.finditer(text))
        for start, end in spans:
            boxes = []
            offset = 0
            for word, x, y, right, bottom in words:
                if offset < end and offset + len(word) > start:
                    boxes.append((x, y, right, bottom))
                offset += len(word) + 1
            if boxes:
                x, y, right, bottom = zip(*boxes)
                region = region_from_pixels((min(x), min(y), max(right), max(bottom)), size, "text")
                if region not in regions:
                    regions.append(region)
    return regions


def inspect(raw: bytes) -> dict:
    with Image.open(io.BytesIO(raw)) as image:
        width, height = image.size
        regions = []
        qr_available = True
        try:
            for code in zxingcpp.read_barcodes(image, formats=zxingcpp.BarcodeFormat.QRCode):
                corners = code.position
                points = (corners.top_left, corners.top_right, corners.bottom_left, corners.bottom_right)
                xs, ys = [p.x for p in points], [p.y for p in points]
                regions.append(region_from_pixels((min(xs), min(ys), max(xs), max(ys)), image.size, "qr"))
        except (RuntimeError, ValueError):
            qr_available = False
        ocr_available = False
        try:
            ocr = subprocess.run(
                ["tesseract", "stdin", "stdout", "-l", "vie+eng", "--psm", "11", "tsv"],
                input=raw,
                stdout=subprocess.PIPE,
                stderr=subprocess.DEVNULL,
                timeout=6,
                check=True,
                env={**os.environ, "OMP_THREAD_LIMIT": "1"},
            )
            tsv = ocr.stdout.decode(errors="replace")
            if tsv.startswith("level\tpage_num\t"):
                regions.extend(text_regions(tsv, image.size))
                ocr_available = True
        except (OSError, subprocess.SubprocessError):
            pass
    return {
        "width": width,
        "height": height,
        "regions": regions[:MAX_REGIONS],
        "ocr_available": ocr_available,
        "qr_available": qr_available,
    }
