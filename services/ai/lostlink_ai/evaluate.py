"""Locked object-isolated evaluation. No bundled or fabricated quality dataset."""

import argparse
import hashlib
import json
import re
import time
from pathlib import Path

import numpy as np
import psutil

from .embedding import embedder


def load_dataset(path: Path):
    rows = [json.loads(line) for line in path.read_text().splitlines() if line.strip()]
    seen, splits = set(), {}
    image_contents = {}
    for row in rows:
        if row["id"] in seen:
            raise ValueError("Duplicate record id")
        seen.add(row["id"])
        if row["split"] not in ("calibration", "test") or row["role"] not in (
            "query",
            "candidate",
            "distractor",
        ):
            raise ValueError("Invalid split/role")
        if row["kind"] not in ("LOST", "FOUND"):
            raise ValueError("Invalid kind")
        oid = row["object_id"]
        if oid in splits and splits[oid] != row["split"]:
            raise ValueError("Object leakage between calibration and test")
        splits[oid] = row["split"]
        for filename in row.get("images", []):
            image = (path.parent / filename).resolve()
            if not image.is_relative_to(path.parent.resolve()) or not image.is_file():
                raise ValueError("Image must exist inside dataset directory")
            content_hash = hashlib.sha256(image.read_bytes()).hexdigest()
            previous = image_contents.get(content_hash)
            identity = (row["object_id"], row["split"], row["role"] == "query")
            if previous is not None and previous != identity:
                raise ValueError("Image content leakage across objects, splits or query/gallery")
            image_contents[content_hash] = identity
        if not row.get("text") and not row.get("images"):
            raise ValueError("Text or image required")
    for q in (r for r in rows if r["role"] == "query"):
        if not any(
            c["object_id"] == q["object_id"]
            and c["split"] == q["split"]
            and c["kind"] != q["kind"]
            and c["role"] == "candidate"
            for c in rows
        ):
            raise ValueError("Query has no opposite-kind positive candidate")
    return rows


def fingerprint(path, rows):
    digest = hashlib.sha256(path.read_bytes())
    for filename in sorted({f for r in rows for f in r.get("images", [])}):
        digest.update(filename.encode())
        digest.update((path.parent / filename).read_bytes())
    return digest.hexdigest()


def metrics(rankings):
    if not rankings:
        raise ValueError("No queries evaluated")
    return {
        "Recall@5": sum(rank is not None for rank in rankings) / len(rankings),
        "MRR@5": sum(1 / rank if rank else 0 for rank in rankings) / len(rankings),
        "queries": len(rankings),
    }


def validate_size(rows):
    if (
        len({r["object_id"] for r in rows if r["role"] == "query"}) < 100
        or sum(r["role"] == "distractor" for r in rows) < 200
    ):
        raise ValueError("Acceptance dataset requires >=100 query objects and >=200 distractor posts")
    if {r["split"] for r in rows if r["role"] == "query"} != {"calibration", "test"}:
        raise ValueError("Both calibration and locked test queries required")
    for oid in {r["object_id"] for r in rows if r["role"] == "query"}:
        if not any(
            r["object_id"] == oid and r["role"] == "query" and r.get("images") and r.get("text", "").strip()
            for r in rows
        ) or not any(
            r["object_id"] == oid
            and r["role"] == "candidate"
            and r.get("images")
            and r.get("text", "").strip()
            for r in rows
        ):
            raise ValueError("Each evaluated object needs distinct query/gallery photos and descriptions")
    query_images = {f for r in rows if r["role"] == "query" for f in r.get("images", [])}
    gallery_images = {f for r in rows if r["role"] != "query" for f in r.get("images", [])}
    if query_images & gallery_images:
        raise ValueError("Query and gallery reuse an identical image file")


def keyword_score(a, b):
    aa, bb = set(re.findall(r"\w+", a.lower())), set(re.findall(r"\w+", b.lower()))
    return len(aa & bb) / max(1, len(aa | bb))


def evaluate(path, rows, split="test"):
    model = embedder()
    embeddings, times = {}, []
    for row in rows:
        if row["split"] != split:
            continue
        started = time.perf_counter()
        embeddings[row["id"]] = model.embed(
            row.get("text", ""), [(path.parent / f).read_bytes() for f in row.get("images", [])]
        )
        times.append(time.perf_counter() - started)
    output = {}
    for method in ("keyword", "image", "combined"):
        ranks, skipped = [], 0
        for q in (r for r in rows if r["role"] == "query" and r["split"] == split):
            candidates = [
                c for c in rows if c["split"] == split and c["role"] != "query" and c["kind"] != q["kind"]
            ]
            if method == "image" and embeddings[q["id"]][1] is None:
                skipped += 1
                continue

            def score(c):
                if method == "keyword":
                    return keyword_score(q.get("text", ""), c.get("text", ""))
                pos = 1 if method == "image" else 0
                left, right = embeddings[q["id"]][pos], embeddings[c["id"]][pos]
                return float(np.dot(left, right)) if left is not None and right is not None else -1.0

            ranked = sorted(candidates, key=lambda c: (-score(c), c["id"]))[:5]
            ranks.append(
                next((i + 1 for i, c in enumerate(ranked) if c["object_id"] == q["object_id"]), None)
            )
        output[method] = {
            **(metrics(ranks) if ranks else {"Recall@5": None, "MRR@5": None, "queries": 0}),
            "skipped_queries": skipped,
        }
    return {
        "split": split,
        "query_objects": len({r["object_id"] for r in rows if r["split"] == split and r["role"] == "query"}),
        "gallery_records": sum(r["split"] == split and r["role"] != "query" for r in rows),
        "distractor_records": sum(r["split"] == split and r["role"] == "distractor" for r in rows),
        "model": model.revision,
        "dataset_sha256": fingerprint(path, rows),
        "results": output,
        "latency_seconds": {"mean": float(np.mean(times)), "p95": float(np.percentile(times, 95))},
        "rss_mib": psutil.Process().memory_info().rss / 1024**2,
        "target_recall_at_5": 0.8,
        "target_met": output["combined"]["Recall@5"] >= 0.8,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("dataset", type=Path)
    parser.add_argument("--lock", type=Path, required=True)
    parser.add_argument("--create-lock", action="store_true")
    parser.add_argument("--output", type=Path)
    parser.add_argument("--split", choices=["calibration", "test"], default="test")
    args = parser.parse_args()
    rows = load_dataset(args.dataset)
    validate_size(rows)
    checksum = fingerprint(args.dataset, rows)
    if args.create_lock:
        if args.lock.exists():
            raise ValueError("Lock exists; do not overwrite locked test set")
        args.lock.write_text(
            json.dumps({"sha256": checksum, "objects": len({r["object_id"] for r in rows})}, indent=2) + "\n"
        )
        print("Dataset validated and locked. No quality result measured yet.")
        return
    if json.loads(args.lock.read_text())["sha256"] != checksum:
        raise ValueError("Dataset changed after lock")
    result = evaluate(args.dataset, rows, args.split)
    encoded = json.dumps(result, indent=2)
    if args.output:
        args.output.write_text(encoded + "\n")
    print(encoded)


if __name__ == "__main__":
    main()
