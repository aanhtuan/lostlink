import io
import threading
from functools import lru_cache

import numpy as np
from PIL import Image

from .config import settings

CATEGORY_PROMPTS: list[tuple[str, str]] = [
    ("electronics", "a photo of a smartphone, laptop, earbuds, headphones, tablet, camera or electronic gadget"),
    ("documents", "a photo of an ID card, student card, passport, driver license, credit card or official document"),
    ("keys", "a photo of house keys, motorbike key, car key fob or keychain"),
    ("bags", "a photo of a leather wallet, purse, backpack, handbag, tote bag or pouch"),
    ("pets", "a photo of a pet dog, cat or domestic animal"),
    ("other", "a photo of glasses, watch, umbrella, clothing, helmet or everyday personal item"),
]

OBJECT_TAG_PROMPTS: list[tuple[str, str]] = [
    ("Ví / bóp", "a photo of a wallet or purse"),
    ("Balo / túi xách", "a photo of a backpack or handbag"),
    ("Điện thoại", "a photo of a smartphone"),
    ("Tai nghe", "a photo of wireless earbuds or headphones"),
    ("Chìa khóa xe", "a photo of a motorbike or car key"),
    ("Chùm chìa khóa", "a photo of keys on a keychain"),
    ("Thẻ / giấy tờ", "a photo of an identification card or bank card"),
    ("Mắt kính", "a photo of eyeglasses or sunglasses"),
    ("Đồng hồ", "a photo of a wristwatch"),
    ("Mũ bảo hiểm", "a photo of a motorcycle helmet"),
    ("Thú cưng (chó/mèo)", "a photo of a dog or cat"),
]

COLOR_TAG_PROMPTS: list[tuple[str, str]] = [
    ("Màu đen", "a black colored object"),
    ("Màu nâu", "a brown leather or brown colored object"),
    ("Màu trắng", "a white colored object"),
    ("Màu xanh dương", "a blue colored object"),
    ("Màu đỏ / cam", "a red or orange colored object"),
    ("Màu xám / bạc", "a gray or silver metallic object"),
]

SENSITIVE_DOC_PROMPTS: list[str] = [
    "a close-up photo of an identity card, national ID, passport, student ID card, or credit card with visible numbers",
    "a photo of a regular everyday object without personal identity numbers",
]


def unit(vector):
    value = np.asarray(vector, dtype=np.float32)
    norm = np.linalg.norm(value)
    if not np.isfinite(value).all() or norm == 0:
        raise ValueError("Invalid embedding")
    return value / norm


def _salience_crops(img: Image.Image) -> list[Image.Image]:
    """Return full frame plus a 60% center crop to reduce cluttered background noise on small items."""
    w, h = img.size
    if w < 120 or h < 120:
        return [img]
    cw, ch = int(w * 0.6), int(h * 0.6)
    left, top = (w - cw) // 2, (h - ch) // 2
    return [img, img.crop((left, top, left + cw, top + ch))]


class Embedder:
    def __init__(self):
        cfg = settings()
        if not cfg.model_enabled:
            raise RuntimeError("Model disabled")
        import torch
        from transformers import AutoModel, AutoProcessor

        torch.set_num_threads(cfg.cpu_threads)
        self.torch = torch
        self.processor = AutoProcessor.from_pretrained(
            cfg.model_id, revision=cfg.model_revision, use_fast=False
        )
        self.model = AutoModel.from_pretrained(cfg.model_id, revision=cfg.model_revision).eval().to("cpu")
        self.revision = f"{cfg.model_id}@{self.model.config._commit_hash or cfg.model_revision}:pad64-salience-v2"
        self.lock = threading.Lock()
        self._prompt_cache: dict[str, np.ndarray] | None = None

    def _encode_texts(self, texts: list[str]) -> np.ndarray:
        inputs = self.processor(
            text=texts,
            padding="max_length",
            truncation=True,
            max_length=self.model.config.text_config.max_position_embeddings,
            return_tensors="pt",
        )
        features = self.model.get_text_features(**inputs).cpu().numpy()
        return np.stack([unit(v) for v in features], axis=0)

    def _ensure_prompt_cache(self) -> dict[str, np.ndarray]:
        if self._prompt_cache is None:
            self._prompt_cache = {
                "categories": self._encode_texts([p for _, p in CATEGORY_PROMPTS]),
                "objects": self._encode_texts([p for _, p in OBJECT_TAG_PROMPTS]),
                "colors": self._encode_texts([p for _, p in COLOR_TAG_PROMPTS]),
                "sensitive": self._encode_texts(SENSITIVE_DOC_PROMPTS),
            }
        return self._prompt_cache

    def _embed_single_image(self, img: Image.Image) -> np.ndarray:
        crops = _salience_crops(img)
        inputs = self.processor(images=crops, return_tensors="pt")
        features = self.model.get_image_features(**inputs).cpu().numpy()
        if len(crops) == 2:
            return unit(0.6 * unit(features[0]) + 0.4 * unit(features[1]))
        return unit(features[0])

    def embed(self, text: str = "", photos: list[bytes] | None = None):
        with self.lock, self.torch.inference_mode():
            tv = iv = None
            if text.strip():
                tv = self._encode_texts([text])[0]
            if photos:
                per_photo = [
                    self._embed_single_image(Image.open(io.BytesIO(data)).convert("RGB"))
                    for data in photos
                ]
                iv = unit(np.mean(per_photo, axis=0))
            available = [v for v in (tv, iv) if v is not None]
            if not available:
                raise ValueError("Text or image required")
            return unit(np.mean(available, axis=0)), iv, tv

    def analyze_photo(self, photo_bytes: bytes) -> dict:
        img = Image.open(io.BytesIO(photo_bytes)).convert("RGB")
        w, h = img.size
        quality_notice = (
            "Ảnh có độ phân giải khá nhỏ; nên chụp rõ nét và đủ sáng để dễ nhận diện hơn."
            if min(w, h) < 220
            else None
        )
        with self.lock, self.torch.inference_mode():
            iv = self._embed_single_image(img)
            prompts = self._ensure_prompt_cache()

            cat_scores = prompts["categories"] @ iv
            cat_idx = int(np.argmax(cat_scores))
            suggested_category = CATEGORY_PROMPTS[cat_idx][0]

            obj_scores = prompts["objects"] @ iv
            obj_idx = int(np.argmax(obj_scores))
            color_scores = prompts["colors"] @ iv
            color_idx = int(np.argmax(color_scores))

            tags: list[str] = []
            if float(obj_scores[obj_idx]) >= 0.06:
                tags.append(OBJECT_TAG_PROMPTS[obj_idx][0])
            if float(color_scores[color_idx]) >= 0.05:
                tags.append(COLOR_TAG_PROMPTS[color_idx][0])

            sens_scores = prompts["sensitive"] @ iv
            sensitive_document = (
                suggested_category == "documents"
                or float(sens_scores[0] - sens_scores[1]) >= 0.03
            )

        return {
            "suggested_category": suggested_category,
            "suggested_tags": tags,
            "sensitive_document": sensitive_document,
            "quality_notice": quality_notice,
            "notice": "Gợi ý tự động từ ảnh, bạn có thể chỉnh lại trước khi lưu.",
        }


@lru_cache(maxsize=1)
def _load_embedder():
    return Embedder()


def vector_literal(v):
    return None if v is None else "[" + ",".join(str(float(x)) for x in v) + "]"


_factory_lock = threading.Lock()


def embedder():
    # Serializing factory calls prevents duplicate multi-GB loads on concurrent first requests.
    with _factory_lock:
        return _load_embedder()


embedder.cache_info = _load_embedder.cache_info

