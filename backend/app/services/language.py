"""Language packs for gentle game instructions and content.

Only non-identifying preferences are used here: the patient's preferred language,
the selected game and the selected difficulty. English vocabulary is grounded in
the vendored COCO/CLEVR metadata. Spanish, French and the additional Phase 6
languages use short, project-authored everyday word lists (see
``localized_content.py``). The full set of selectable codes and native names lives
in ``language_registry.py``; unknown values resolve safely to English. No clinical
or personal data is involved.
"""

from __future__ import annotations

from dataclasses import dataclass

from app.services.dataset import (
    all_thing_labels,
    clevr_colors,
    clevr_materials,
    clevr_shapes,
    clevr_sizes,
    thing_categories_by_supercategory,
)
from app.services.language_registry import (
    DEFAULT_LANGUAGE_CODE,
    canonicalize_language,
    language_definition,
    language_metadata,
    supported_language_codes as _registry_codes,
)

# Backward-compatible label tuple used by the existing Phase 5 tests and callers.
# The complete registry is available through ``supported_language_codes()``.
SUPPORTED_LANGUAGES = ("English", "Spanish", "French")

_GAME_KEYS = (
    "memory-match",
    "attention-sort",
    "pattern-puzzle",
    "word-recall",
    "number-trail",
    "story-order",
)


@dataclass(frozen=True)
class LanguagePack:
    """Everything needed to build and validate one language's challenges."""

    code: str
    label: str
    object_groups: dict[str, tuple[str, ...]]
    labels: tuple[str, ...]
    color_tokens: dict[str, str]
    shape_tokens: dict[str, str]
    material_tokens: dict[str, str]
    size_tokens: dict[str, str]
    titles: dict[str, str]
    instructions: dict[str, str]
    hints: dict[str, str]
    explanations: dict[str, str]
    word_pairs: tuple[tuple[str, str, str], ...]
    story_templates: tuple[str, ...]
    native_name: str = ""
    direction: str = "ltr"
    script: str = "latin"
    support_level: str = "partial"

    @property
    def pattern_tokens(self) -> tuple[str, ...]:
        return tuple(
            dict.fromkeys(
                [
                    *self.color_tokens.values(),
                    *self.shape_tokens.values(),
                    *self.material_tokens.values(),
                    *self.size_tokens.values(),
                ]
            )
        )


def _english_pack() -> LanguagePack:
    grouped = {
        name: labels
        for name, labels in thing_categories_by_supercategory().items()
        if len(labels) >= 3
    }
    return LanguagePack(
        code="en",
        label="English",
        native_name="English",
        direction="ltr",
        script="latin",
        support_level="curated",
        object_groups=grouped,
        labels=all_thing_labels(),
        color_tokens={token: token for token in clevr_colors()},
        shape_tokens={token: token for token in clevr_shapes()},
        material_tokens={token: token for token in clevr_materials()},
        size_tokens={token: token for token in clevr_sizes()},
        titles={
            "memory-match": "Memory Match",
            "attention-sort": "Attention Sort",
            "pattern-puzzle": "Pattern Puzzle",
            "word-recall": "Word Recall",
            "number-trail": "Number Trail",
            "story-order": "Story Order",
        },
        instructions={
            "memory-match": "Match each pair of identical labels. Take your time.",
            "attention-sort": "Sort the items into {target} and other items.",
            "pattern-puzzle": "Choose the option that comes next in the pattern.",
            "word-recall": "Choose the word most closely related to the prompt.",
            "number-trail": "Put the numbers in order from smallest to largest.",
            "story-order": "Put these everyday steps in the right order.",
        },
        hints={
            "number-trail": "Put the numbers in order from smallest to largest.",
            "story-order": "Put these everyday steps in the right order.",
        },
        explanations={
            "memory-match": "The two matching cards belong to the same pair.",
            "attention-sort": "These items belong to the chosen everyday group.",
            "pattern-puzzle": "The pattern repeats in a regular, gentle sequence.",
            "word-recall": "These everyday words are closely related.",
            "number-trail": "Numbers get larger as you move from left to right.",
            "story-order": "Everyday tasks work best one step at a time.",
        },
        word_pairs=(
            ("cup", "bottle", "A cup and a bottle both hold drinks."),
            ("bottle", "cup", "A bottle and a cup both hold drinks."),
            ("spoon", "fork", "A spoon and a fork are both used for eating."),
            ("fork", "spoon", "A fork and a spoon are both used for eating."),
            ("knife", "fork", "A knife and a fork are both used for eating."),
            ("fork", "knife", "A fork and a knife are both used for eating."),
            ("bowl", "spoon", "A bowl and a spoon are both used for eating."),
            ("chair", "couch", "A chair and a couch are both used for sitting."),
            ("couch", "chair", "A couch and a chair are both used for sitting."),
            ("banana", "apple", "A banana and an apple are both fruit."),
            ("apple", "banana", "An apple and a banana are both fruit."),
            ("orange", "apple", "An orange and an apple are both fruit."),
            ("car", "bus", "A car and a bus are both vehicles."),
            ("bus", "car", "A bus and a car are both vehicles."),
            ("dog", "cat", "A dog and a cat are both pets."),
            ("cat", "dog", "A cat and a dog are both pets."),
            ("keyboard", "mouse", "A keyboard and a mouse are both used with a computer."),
            ("mouse", "keyboard", "A mouse and a keyboard are both used with a computer."),
            ("scissors", "knife", "Scissors and a knife both cut things."),
        ),
        story_templates=(
            "Get the {object}.",
            "Wash the {object}.",
            "Dry the {object}.",
            "Check that the {object} is clean.",
            "Put the {object} away.",
        ),
    )


def _spanish_pack() -> LanguagePack:
    groups = {
        "comida": ("manzana", "plátano", "naranja", "pan", "queso", "zanahoria", "tomate"),
        "hogar": ("taza", "cuchara", "tenedor", "cuenco", "botella", "silla", "mesa", "llave"),
        "animales": ("perro", "gato", "pájaro", "pez", "caballo", "oveja"),
        "vehículos": ("coche", "autobús", "bicicleta", "tren", "barco"),
    }
    return LanguagePack(
        code="es",
        label="Spanish",
        native_name="Español",
        direction="ltr",
        script="latin",
        support_level="curated",
        object_groups=groups,
        labels=tuple(sorted({label for labels in groups.values() for label in labels})),
        color_tokens={
            "gray": "gris",
            "red": "rojo",
            "blue": "azul",
            "green": "verde",
            "brown": "marrón",
            "purple": "morado",
            "cyan": "cian",
            "yellow": "amarillo",
        },
        shape_tokens={"cube": "cubo", "sphere": "esfera", "cylinder": "cilindro"},
        material_tokens={"rubber": "goma", "metal": "metal"},
        size_tokens={"large": "grande", "small": "pequeño"},
        titles={
            "memory-match": "Emparejar tarjetas",
            "attention-sort": "Clasificar objetos",
            "pattern-puzzle": "Secuencia de formas",
            "word-recall": "Palabras relacionadas",
            "number-trail": "Camino de números",
            "story-order": "Ordenar la historia",
        },
        instructions={
            "memory-match": "Empareja cada par de tarjetas iguales. Tómate tu tiempo.",
            "attention-sort": "Separa los objetos en {target} y otros objetos.",
            "pattern-puzzle": "Elige la opción que sigue en el patrón.",
            "word-recall": "Elige la palabra más relacionada con la palabra dada.",
            "number-trail": "Pon los números en orden, del más pequeño al más grande.",
            "story-order": "Pon estos pasos cotidianos en el orden correcto.",
        },
        hints={
            "number-trail": "Pon los números en orden, del más pequeño al más grande.",
            "story-order": "Pon estos pasos cotidianos en el orden correcto.",
        },
        explanations={
            "memory-match": "Las dos tarjetas forman el mismo par.",
            "attention-sort": "Estos objetos pertenecen al grupo elegido.",
            "pattern-puzzle": "El patrón se repite de forma sencilla y regular.",
            "word-recall": "Estas palabras cotidianas están relacionadas.",
            "number-trail": "Los números aumentan de izquierda a derecha.",
            "story-order": "Las tareas cotidianas funcionan mejor paso a paso.",
        },
        word_pairs=(
            ("taza", "botella", "Una taza y una botella sirven para beber."),
            ("botella", "taza", "Una botella y una taza sirven para beber."),
            ("cuchara", "tenedor", "Una cuchara y un tenedor se usan para comer."),
            ("tenedor", "cuchara", "Un tenedor y una cuchara se usan para comer."),
            ("manzana", "plátano", "Una manzana y un plátano son frutas."),
            ("plátano", "manzana", "Un plátano y una manzana son frutas."),
            ("perro", "gato", "Un perro y un gato son mascotas."),
            ("gato", "perro", "Un gato y un perro son mascotas."),
            ("coche", "autobús", "Un coche y un autobús son vehículos."),
            ("autobús", "coche", "Un autobús y un coche son vehículos."),
            ("silla", "mesa", "Una silla y una mesa son muebles."),
            ("mesa", "silla", "Una mesa y una silla son muebles."),
        ),
        story_templates=(
            "Toma {object}.",
            "Lava {object}.",
            "Seca {object}.",
            "Comprueba que {object} está limpio.",
            "Guarda {object}.",
        ),
    )


def _french_pack() -> LanguagePack:
    groups = {
        "nourriture": ("pomme", "banane", "orange", "pain", "fromage", "carotte", "tomate"),
        "maison": ("tasse", "cuillère", "fourchette", "bol", "bouteille", "chaise", "table", "clé"),
        "animaux": ("chien", "chat", "oiseau", "poisson", "cheval", "mouton"),
        "véhicules": ("voiture", "bus", "vélo", "train", "bateau"),
    }
    return LanguagePack(
        code="fr",
        label="French",
        native_name="Français",
        direction="ltr",
        script="latin",
        support_level="curated",
        object_groups=groups,
        labels=tuple(sorted({label for labels in groups.values() for label in labels})),
        color_tokens={
            "gray": "gris",
            "red": "rouge",
            "blue": "bleu",
            "green": "vert",
            "brown": "brun",
            "purple": "violet",
            "cyan": "cyan",
            "yellow": "jaune",
        },
        shape_tokens={"cube": "cube", "sphere": "sphère", "cylinder": "cylindre"},
        material_tokens={"rubber": "caoutchouc", "metal": "métal"},
        size_tokens={"large": "grand", "small": "petit"},
        titles={
            "memory-match": "Cartes à associer",
            "attention-sort": "Trier les objets",
            "pattern-puzzle": "Suite de formes",
            "word-recall": "Mots associés",
            "number-trail": "Chemin des nombres",
            "story-order": "Remettre l'histoire en ordre",
        },
        instructions={
            "memory-match": "Associez chaque paire de cartes identiques. Prenez votre temps.",
            "attention-sort": "Triez les objets en {target} et autres objets.",
            "pattern-puzzle": "Choisissez l'option qui vient ensuite dans la suite.",
            "word-recall": "Choisissez le mot le plus proche du mot proposé.",
            "number-trail": "Rangez les nombres du plus petit au plus grand.",
            "story-order": "Remettez ces étapes quotidiennes dans le bon ordre.",
        },
        hints={
            "number-trail": "Rangez les nombres du plus petit au plus grand.",
            "story-order": "Remettez ces étapes quotidiennes dans le bon ordre.",
        },
        explanations={
            "memory-match": "Les deux cartes forment la même paire.",
            "attention-sort": "Ces objets appartiennent au groupe choisi.",
            "pattern-puzzle": "La suite se répète de façon simple et régulière.",
            "word-recall": "Ces mots quotidiens sont proches l'un de l'autre.",
            "number-trail": "Les nombres augmentent de gauche à droite.",
            "story-order": "Les tâches quotidiennes sont plus faciles étape par étape.",
        },
        word_pairs=(
            ("tasse", "bouteille", "Une tasse et une bouteille servent à boire."),
            ("bouteille", "tasse", "Une bouteille et une tasse servent à boire."),
            ("cuillère", "fourchette", "Une cuillère et une fourchette servent à manger."),
            ("fourchette", "cuillère", "Une fourchette et une cuillère servent à manger."),
            ("pomme", "banane", "Une pomme et une banane sont des fruits."),
            ("banane", "pomme", "Une banane et une pomme sont des fruits."),
            ("chien", "chat", "Un chien et un chat sont des animaux familiers."),
            ("chat", "chien", "Un chat et un chien sont des animaux familiers."),
            ("voiture", "bus", "Une voiture et un bus sont des véhicules."),
            ("bus", "voiture", "Un bus et une voiture sont des véhicules."),
            ("chaise", "table", "Une chaise et une table sont des meubles."),
            ("table", "chaise", "Une table et une chaise sont des meubles."),
        ),
        story_templates=(
            "Prends {object}.",
            "Lave {object}.",
            "Sèche {object}.",
            "Vérifie que {object} est propre.",
            "Range {object}.",
        ),
    )


def _pack_from_localized_content(code: str) -> LanguagePack:
    """Build a pack from the curated per-language everyday vocabulary tables."""
    from app.services.localized_content import LOCALIZED_CONTENT

    data = LOCALIZED_CONTENT[code]
    definition = language_definition(code)
    groups = {name: tuple(labels) for name, labels in data["groups"].items()}
    labels = tuple(sorted({label for values in groups.values() for label in values}))
    return LanguagePack(
        code=code,
        label=definition.label,
        native_name=definition.native_name,
        direction=definition.direction,
        script=definition.script,
        support_level=definition.support_level,
        object_groups=groups,
        labels=labels,
        color_tokens={key: value for key, value in data["colors"].items()},
        shape_tokens={key: value for key, value in data["shapes"].items()},
        material_tokens={key: value for key, value in data["materials"].items()},
        size_tokens={key: value for key, value in data["sizes"].items()},
        titles=dict(data["titles"]),
        instructions=dict(data["instructions"]),
        hints=dict(data["hints"]),
        explanations=dict(data["explanations"]),
        word_pairs=tuple(tuple(pair) for pair in data["word_pairs"]),
        story_templates=tuple(data["story_templates"]),
    )


_CORE_PACKS = (_english_pack(), _spanish_pack(), _french_pack())
_PACKS_BY_CODE: dict[str, LanguagePack] = {pack.code: pack for pack in _CORE_PACKS}
for _code in _registry_codes():
    if _code not in _PACKS_BY_CODE:
        _PACKS_BY_CODE[_code] = _pack_from_localized_content(_code)

# Kept by label for backward compatibility with Phase 5 callers and tests.
_PACKS: dict[str, LanguagePack] = {pack.label: pack for pack in _PACKS_BY_CODE.values()}


def canonical_language(value: str | None) -> str:
    """Return a supported language label, defaulting to English when unknown.

    The label return type is intentional: Phase 5 generation and tests rely on
    it. New code should use ``canonical_language_code`` when a code is needed.
    """
    code = canonicalize_language(value)
    if code is None or code not in _PACKS_BY_CODE:
        return _PACKS_BY_CODE[DEFAULT_LANGUAGE_CODE].label
    return _PACKS_BY_CODE[code].label


def canonical_language_code(value: str | None) -> str:
    """Return a registered language code, defaulting safely to ``en``."""
    code = canonicalize_language(value)
    return code if code in _PACKS_BY_CODE else DEFAULT_LANGUAGE_CODE


def language_pack(value: str | None) -> LanguagePack:
    """Return the pack for a preferred language, with an English graceful fallback."""
    code = canonical_language_code(value)
    return _PACKS_BY_CODE[code]


def pack_for_label(label: str) -> LanguagePack:
    """Return a pack by its canonical label or code."""
    code = canonical_language_code(label)
    return _PACKS_BY_CODE[code]


def supported_language_codes() -> tuple[str, ...]:
    """All codes registered for selection (content may be partial)."""
    return _registry_codes()


def supported_language_metadata() -> tuple[dict[str, str], ...]:
    """Metadata for API clients and language pickers."""
    return language_metadata()


def validate_game_keys(game_type: str) -> None:
    """Guard against accidental use of an unsupported game key in a pack."""
    if game_type not in _GAME_KEYS:
        raise ValueError(f"Unsupported game type: {game_type}")
