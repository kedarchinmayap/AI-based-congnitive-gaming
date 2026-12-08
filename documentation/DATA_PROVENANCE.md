# Dataset provenance and attribution

Extraction date for all vendored data files: **2026-11-17**

This project vendors only small, licensed metadata files. **No COCO images are vendored**, and no
CLEVR images are vendored. Game content is generated locally from the licensed label tokens below,
or, when an optional LLM provider is configured, from prompts restricted to those same tokens and
the request's game type, difficulty, canonical preferred language, avoid keys and schema
instructions. English uses the vendored COCO/CLEVR tokens below. Spanish, French and the
additional Phase 6 languages use short project-authored everyday word lists in
`backend/app/services/localized_content.py`; no external data was copied for those lists.
The language registry metadata in `backend/app/services/language_registry.py` is likewise
project-authored. No third-party translation service or paid NLP API was used.

## 1. COCO panoptic thing categories

- Vendored file: [`datasets/coco_categories.json`](../datasets/coco_categories.json)
- Exact source URL: <https://raw.githubusercontent.com/cocodataset/panopticapi/master/panoptic_coco_categories.json>
- Dataset website / terms: <https://cocodataset.org/#termsofuse>
- Exact terms source used for verification: <https://raw.githubusercontent.com/cocodataset/cocodataset.github.io/master/dataset/termsofuse.htm>
- License name: **Creative Commons Attribution 4.0 License (CC BY 4.0)**
- License URL: <https://creativecommons.org/licenses/by/4.0/> (legalcode: <https://creativecommons.org/licenses/by/4.0/legalcode>)
- Exact official statement (COCO annotations and website):

  > The annotations in this dataset along with this website belong to the COCO Consortium and are licensed under a Creative Commons Attribution 4.0 License.

- Attribution text used by this project:

  > COCO Consortium. COCO: Common Objects in Context. <https://cocodataset.org/>. Licensed under CC BY 4.0.

### Extraction and use

The official source is a JSON array containing both `thing` and `stuff` categories. This project
keeps only entries where `isthing == 1` (80 categories) and retains only `id`, `name` and
`supercategory`. The official `color` values are omitted. Nothing is invented: every retained
category name and supercategory name is copied from the official source.

### Mapping to game content

- `supercategory` names (for example `animal`, `food`, `kitchen`, `vehicle`) are used directly as
  `attention-sort` target categories.
- `name` values (for example `apple`, `cup`, `spoon`, `chair`) are used as licensed vocabulary for
  `memory-match` card labels, `attention-sort` items, `word-recall` prompts/options and object
  tokens inside `story-order` steps.
- Labels are also supplied to the optional LLM prompt as an explicit allow-list so generated
  content stays grounded in the licensed dataset.

COCO images themselves are **not** downloaded, vendored, displayed or redistributed by this
project. The COCO site notes that the Consortium does not own image copyrights; this project does
not use those images.

## 2. CLEVR image-generation properties

- Vendored file: [`datasets/clevr_properties.json`](../datasets/clevr_properties.json)
- Exact source URL: <https://raw.githubusercontent.com/facebookresearch/clevr-dataset-gen/main/image_generation/data/properties.json>
- Dataset page: <https://cs.stanford.edu/people/jcjohns/clevr/>
- Generation repository: <https://github.com/facebookresearch/clevr-dataset-gen>
- License name: **Creative Commons CC BY 4.0 license**
- License URL: <https://creativecommons.org/licenses/by/4.0/>
- Exact official statement (CLEVR dataset page):

  > All data is released under the Creative Commons CC BY 4.0 license.

- Attribution text used by this project:

  > Johnson, Hariharan, van der Maaten, Fei-Fei, Zitnick and Girshick. *CLEVR: A Diagnostic Dataset
  > for Compositional Language and Elementary Visual Reasoning*. CVPR 2017.
  > <https://cs.stanford.edu/people/jcjohns/clevr/>. Licensed under CC BY 4.0.

### Extraction and use

The official `properties.json` object is vendored unchanged under a `properties` key: `shapes`
(`cube`, `sphere`, `cylinder`), `colors` (`gray`, `red`, `blue`, `green`, `brown`, `purple`, `cyan`,
`yellow`), `materials` (`rubber`, `metal`) and `sizes` (`large`, `small`). No images are vendored.

### Mapping to game content

- `colors` and `shapes` are combined into `pattern-puzzle` sequence and option strings such as
  `red cube` or `blue sphere`.
- `sizes` and `materials` are exposed by the dataset loader and may be used as additional
  pattern attributes in generated puzzles.
- The loader exposes all four property groups to the optional LLM prompt as licensed tokens.

## 3. Curated multilingual everyday vocabulary (Phase 5)

- Location: `backend/app/services/language.py`
- Origin: authored for this project; no external dataset, website, image or copyrighted
  text was copied.
- Scope: short Spanish and French lists of familiar household items, food, animals,
  vehicles, daily actions, colors, shapes and gentle explanations, plus localized titles
  and instructions for the six existing games. English continues to use the licensed
  COCO/CLEVR tokens above.
- Use: fallback content and prompt allow-lists for `preferred_language` values of
  `Spanish` or `French`. Unknown values fall back to English.
- Licensing: original project content supplied under the same terms as this repository.
  These lists contain no patient data, clinical claims or assessment language.

## 4. Language registry and localized content (Phase 6)

- Location: `backend/app/services/language_registry.py` (19 language codes, aliases and
  metadata) and `backend/app/services/localized_content.py` (project-authored titles,
  instructions, everyday vocabulary and gentle explanations).
- UI translations: `frontend/src/i18n/messages/*.ts` and the registry in
  `frontend/src/i18n/registry.ts`.
- Origin: **authored for this project**; no external dataset, website, translation service
  or paid NLP API was used. English fallback content is drawn from the licensed COCO/CLEVR
  tokens above.
- Scope: 19 registered languages (English, Hindi, Kannada, Telugu, Tamil, Urdu, Arabic,
  Spanish, French and others). English, Spanish and French have the most-reviewed content;
  the other 16 are **partial** catalogues that deliberately fall back to English for missing
  keys. This is gentle familiar-content practice, not linguistic assessment.
- Use: deterministic fallback content, prompt allow-lists and language-aware validation.
  Unknown language values fall back safely to English; the stdlib NLP helpers need no key.
- Licensing: original project content supplied under the same terms as this repository.
  It contains no patient data, clinical claims or assessment language.

## Citation summary

- **COCO Consortium.** *COCO: Common Objects in Context.* <https://cocodataset.org/>. Annotations
  and website licensed CC BY 4.0.
- **Justin Johnson, Bharath Hariharan, Laurens van der Maaten, Fei-Fei Li, C. Lawrence Zitnick and
  Ross Girshick.** *CLEVR: A Diagnostic Dataset for Compositional Language and Elementary Visual
  Reasoning.* IEEE/CVF Conference on Computer Vision and Pattern Recognition (CVPR), 2017. Data
  licensed CC BY 4.0.

These attributions are provided for transparency and compliance with the CC BY 4.0 requirements.
The games are intended as gentle everyday practice activities and make no clinical claims.
