import json

import pytest
from lostlink_ai.evaluate import load_dataset, metrics, validate_size


def test_metrics():
    assert metrics([1, 2, None, 5]) == {"Recall@5": 0.75, "MRR@5": 0.425, "queries": 4}


def test_object_leakage(tmp_path):
    path = tmp_path / "data.jsonl"
    path.write_text(
        "\n".join(
            json.dumps(
                {
                    "id": str(i),
                    "object_id": "same",
                    "split": split,
                    "role": "query",
                    "kind": "LOST",
                    "text": "Ví nâu",
                }
            )
            for i, split in enumerate(["calibration", "test"])
        )
    )
    with pytest.raises(ValueError, match="leakage"):
        load_dataset(path)


def test_small_dataset_cannot_be_acceptance():
    with pytest.raises(ValueError, match="100"):
        validate_size([])


def test_copied_photo_cannot_bypass_leakage_by_renaming(tmp_path):
    (tmp_path / "a.jpg").write_bytes(b"same image contents")
    (tmp_path / "b.jpg").write_bytes(b"same image contents")
    rows = [
        {
            "id": "q",
            "object_id": "wallet",
            "split": "test",
            "role": "query",
            "kind": "LOST",
            "text": "Ví nâu",
            "images": ["a.jpg"],
        },
        {
            "id": "c",
            "object_id": "wallet",
            "split": "test",
            "role": "candidate",
            "kind": "FOUND",
            "text": "Ví nâu",
            "images": ["b.jpg"],
        },
    ]
    path = tmp_path / "data.jsonl"
    path.write_text("\n".join(json.dumps(row) for row in rows))
    with pytest.raises(ValueError, match="content leakage"):
        load_dataset(path)
