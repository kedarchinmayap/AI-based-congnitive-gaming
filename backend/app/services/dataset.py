"""Local loader for the licensed dataset metadata vendored at project root.

Only small metadata files are read; no dataset images or network calls are used.
The files are described in ``documentation/DATA_PROVENANCE.md``.
"""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

# backend/app/services/dataset.py -> parents[3] is the project root.
DATASET_DIR = Path(__file__).resolve().parents[3] / "datasets"
COCO_FILE = DATASET_DIR / "coco_categories.json"
CLEVR_FILE = DATASET_DIR / "clevr_properties.json"


def _read_json(path: Path) -> dict[str, Any]:
    """Read one vendored JSON file with a clear error when it is missing."""
    if not path.is_file():
        raise FileNotFoundError(
            f"Required dataset file not found: {path}. "
            f"Expected the licensed file at <project root>/datasets/{path.name}; "
            "see documentation/DATA_PROVENANCE.md."
        )
    try:
        payload = json.loads(path.read_text(encoding="utf-8-sig"))
    except json.JSONDecodeError as exc:
        raise ValueError(f"Dataset file {path.name} is not valid JSON: {exc}") from exc
    if not isinstance(payload, dict):
        raise ValueError(f"Dataset file {path.name} must contain a JSON object")
    if not isinstance(payload.get("provenance"), dict):
        raise ValueError(f"Dataset file {path.name} is missing its provenance object")
    return payload


@lru_cache(maxsize=1)
def load_coco_categories() -> tuple[dict[str, Any], ...]:
    """Return the licensed COCO thing categories (id, name, supercategory)."""
    payload = _read_json(COCO_FILE)
    raw = payload.get("categories")
    if not isinstance(raw, list) or not raw:
        raise ValueError("datasets/coco_categories.json must contain a non-empty 'categories' list")

    categories: list[dict[str, Any]] = []
    seen_ids: set[int] = set()
    for item in raw:
        if not isinstance(item, dict):
            raise ValueError("COCO categories must be JSON objects")
        try:
            category_id = int(item["id"])
            name = str(item["name"]).strip()
            supercategory = str(item["supercategory"]).strip()
        except (KeyError, TypeError, ValueError) as exc:
            raise ValueError("COCO category entries need numeric id and string name/supercategory") from exc
        if not name or not supercategory:
            raise ValueError("COCO category names and supercategories must not be empty")
        if category_id in seen_ids:
            raise ValueError(f"Duplicate COCO category id: {category_id}")
        seen_ids.add(category_id)
        categories.append({"id": category_id, "name": name, "supercategory": supercategory})

    return tuple(sorted(categories, key=lambda entry: entry["id"]))


@lru_cache(maxsize=1)
def thing_categories_by_supercategory() -> dict[str, tuple[str, ...]]:
    """Map each COCO thing supercategory to its sorted category labels."""
    grouped: dict[str, list[str]] = {}
    for category in load_coco_categories():
        grouped.setdefault(category["supercategory"], []).append(category["name"])
    return {key: tuple(sorted(labels)) for key, labels in sorted(grouped.items())}


@lru_cache(maxsize=1)
def all_thing_labels() -> tuple[str, ...]:
    """Return every licensed COCO thing label, sorted and de-duplicated."""
    return tuple(sorted({category["name"] for category in load_coco_categories()}))


@lru_cache(maxsize=1)
def supercategory_for_label() -> dict[str, str]:
    """Map each COCO thing label to its supercategory."""
    return {category["name"]: category["supercategory"] for category in load_coco_categories()}


@lru_cache(maxsize=1)
def load_clevr_properties() -> dict[str, tuple[str, ...]]:
    """Return CLEVR attribute tokens: shapes, colors, materials and sizes."""
    payload = _read_json(CLEVR_FILE)
    raw = payload.get("properties")
    if not isinstance(raw, dict):
        raise ValueError("datasets/clevr_properties.json must contain a 'properties' object")

    groups: dict[str, tuple[str, ...]] = {}
    for group in ("shapes", "colors", "materials", "sizes"):
        values = raw.get(group)
        if not isinstance(values, dict) or not values:
            raise ValueError(f"CLEVR properties must contain a non-empty '{group}' object")
        tokens = tuple(str(token).strip() for token in values.keys())
        if any(not token for token in tokens):
            raise ValueError(f"CLEVR '{group}' tokens must not be empty")
        groups[group] = tokens
    return groups


@lru_cache(maxsize=1)
def clevr_colors() -> tuple[str, ...]:
    """Return the official CLEVR color tokens."""
    return load_clevr_properties()["colors"]


@lru_cache(maxsize=1)
def clevr_shapes() -> tuple[str, ...]:
    """Return the official CLEVR shape tokens."""
    return load_clevr_properties()["shapes"]


@lru_cache(maxsize=1)
def clevr_materials() -> tuple[str, ...]:
    """Return the official CLEVR material tokens."""
    return load_clevr_properties()["materials"]


@lru_cache(maxsize=1)
def clevr_sizes() -> tuple[str, ...]:
    """Return the official CLEVR size tokens."""
    return load_clevr_properties()["sizes"]
