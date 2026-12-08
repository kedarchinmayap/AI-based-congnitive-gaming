"""Tests for the licensed dataset metadata vendored at project root."""

from app.services import dataset


def test_dataset_files_have_provenance_and_real_thing_categories() -> None:
    coco = dataset.load_coco_categories()
    clevr = dataset.load_clevr_properties()

    assert dataset.COCO_FILE.is_file()
    assert dataset.CLEVR_FILE.is_file()
    assert len(coco) == 80
    assert all({"id", "name", "supercategory"} <= set(category) for category in coco)
    assert "extraction_date" in dataset._read_json(dataset.COCO_FILE)["provenance"]
    assert "extraction_date" in dataset._read_json(dataset.CLEVR_FILE)["provenance"]
    assert set(clevr) == {"shapes", "colors", "materials", "sizes"}


def test_cached_helpers_expose_dataset_tokens() -> None:
    grouped = dataset.thing_categories_by_supercategory()
    labels = dataset.all_thing_labels()

    assert grouped is dataset.thing_categories_by_supercategory()
    assert labels is dataset.all_thing_labels()
    assert "animal" in grouped
    assert "apple" in grouped["food"]
    assert "apple" in labels
    assert len(labels) == 80
    assert set(dataset.clevr_colors()) == {"gray", "red", "blue", "green", "brown", "purple", "cyan", "yellow"}
    assert set(dataset.clevr_shapes()) == {"cube", "sphere", "cylinder"}
    assert set(dataset.clevr_materials()) == {"rubber", "metal"}
    assert set(dataset.clevr_sizes()) == {"large", "small"}
