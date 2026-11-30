"""CPU smoke benchmark on synthetic input, not a retrieval quality result."""

import argparse
import io
import json
import resource
import time
from pathlib import Path

import psutil
from PIL import Image

from .embedding import embedder


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--output", type=Path)
    args = p.parse_args()
    started = time.perf_counter()
    model = embedder()
    load = time.perf_counter() - started
    image = io.BytesIO()
    Image.new("RGB", (320, 240), "saddlebrown").save(image, "JPEG")
    latency = []
    for _ in range(3):
        t = time.perf_counter()
        v, iv, tv = model.embed("Ví màu nâu bị thất lạc tại TP.HCM", [image.getvalue()])
        latency.append(time.perf_counter() - t)
    result = {
        "model": model.revision,
        "parameters": sum(p.numel() for p in model.model.parameters()),
        "device": "cpu",
        "threads": model.torch.get_num_threads(),
        "load_seconds": load,
        "inference_seconds": latency,
        "rss_mib": psutil.Process().memory_info().rss / 1024**2,
        "peak_rss_mib": resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024,
        "vector_dimensions": len(v),
        "image_dimensions": len(iv),
        "text_dimensions": len(tv),
        "notice": "Synthetic smoke benchmark only; no Recall/MRR quality claim.",
    }
    encoded = json.dumps(result, indent=2)
    if args.output:
        args.output.write_text(encoded + "\n")
    print(encoded)


if __name__ == "__main__":
    main()
