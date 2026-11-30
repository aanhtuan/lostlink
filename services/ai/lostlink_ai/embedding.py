import io
import threading
from functools import lru_cache

import numpy as np
from PIL import Image

from .config import settings


def unit(vector):
    value = np.asarray(vector, dtype=np.float32)
    norm = np.linalg.norm(value)
    if not np.isfinite(value).all() or norm == 0:
        raise ValueError("Invalid embedding")
    return value / norm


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
        self.revision = f"{cfg.model_id}@{self.model.config._commit_hash or cfg.model_revision}:pad64-mean-v1"
        self.lock = threading.Lock()

    def embed(self, text: str = "", photos: list[bytes] | None = None):
        with self.lock, self.torch.inference_mode():
            tv = iv = None
            if text.strip():
                inputs = self.processor(
                    text=[text],
                    padding="max_length",
                    truncation=True,
                    max_length=self.model.config.text_config.max_position_embeddings,
                    return_tensors="pt",
                )
                features = self.model.get_text_features(**inputs)
                tv = unit(features.cpu().numpy()[0])
            if photos:
                images = [Image.open(io.BytesIO(data)).convert("RGB") for data in photos]
                inputs = self.processor(images=images, return_tensors="pt")
                features = self.model.get_image_features(**inputs).cpu().numpy()
                iv = unit(np.mean([unit(v) for v in features], axis=0))
            available = [v for v in (tv, iv) if v is not None]
            if not available:
                raise ValueError("Text or image required")
            return unit(np.mean(available, axis=0)), iv, tv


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
