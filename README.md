# AI-Based Cognitive Gaming for Dementia Patients

**Phase 7 — final integration, quality assurance and deployment preparation.** Phases 1–6
are preserved and verified: FastAPI + SQLAlchemy + SQLite with cookie-based authentication,
a React + TypeScript + Vite + Tailwind client with accessible dashboard, games, profile,
progress and settings pages, 19 selectable languages, provider-independent NLP, and six
playable cognitive games with deterministic licensed fallback content. This final phase
adds production configuration guards, deployment templates and documentation, fixes a small
set of genuine defects, and records honest verification results. See
[Phase 7](#phase-7-final-integration-qa-and-deployment) for the demo checklist and college
review explanation, and [Phase 6](#phase-6-multilingual-localization) for the multilingual
architecture, support matrix and limitations.

## Project structure

```text
dementia-ai-project/
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   │   ├── auth/       Route guard
│   │   │   ├── games/      Playable games, shared shell, session hook, engine and tests
│   │   │   ├── layout/     App shell, sidebar, mobile navigation, auth layout
│   │   │   └── ui/         Existing accessible UI primitives
│   │   ├── data/           Game catalogue metadata (patient data comes from the API)
│   │   ├── i18n/           Phase 6 locale registry, translations, provider, Intl helpers
│   │   ├── lib/            Typed API client and tests
│   │   ├── pages/          Login, Register, Dashboard, Games, Game, Profile, Progress, Settings
│   │   ├── App.tsx
│   │   ├── index.css       Design tokens + RTL/native-script font fallbacks
│   │   └── main.tsx
│   ├── .env.example
│   ├── .env.production.example
│   ├── package.json
│   └── vite.config.ts
├── backend/
│   ├── app/
│   │   ├── routers/        health, auth, profile, sessions, dashboard, progress, games,
│   │   │                   languages, nlp
│   │   ├── services/       progress, dataset, llm, game_generation, game_scoring,
│   │   │                   content_safety, personalization, language, language_registry,
│   │   │                   nlp, localized_content
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── main.py
│   │   ├── models.py
│   │   ├── schemas.py
│   │   └── security.py
│   ├── tests/              Pytest suite using isolated in-memory SQLite
│   ├── .env.example
│   ├── .env.production.example
│   ├── pytest.ini
│   ├── requirements.txt
│   └── dementia.db         Development SQLite file (never reset by startup)
├── datasets/
│   ├── coco_categories.json
│   └── clevr_properties.json
├── deployment/             nginx, Docker and compose TEMPLATES (not executed here)
│   ├── nginx.conf
│   ├── backend.Dockerfile
│   ├── frontend.Dockerfile
│   └── docker-compose.yml
└── documentation/
    ├── DATA_PROVENANCE.md
    └── DEPLOYMENT.md
```

## Prerequisites

- Node.js **20.19+** and npm
- Python **3.11+**

## Backend setup

```bash
cd backend
python -m venv .venv
```

Activate the virtual environment:

```bash
# Windows (PowerShell)
.\.venv\Scripts\Activate.ps1

# macOS / Linux
source .venv/bin/activate
```

Install dependencies, optionally copy the environment example, and start the server:

```bash
pip install -r requirements.txt
cp .env.example .env          # Windows: Copy-Item .env.example .env
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

On Windows from `backend/`, the local virtual environment can be used directly:

```powershell
.\.venv\Scripts\python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Startup calls `Base.metadata.create_all`, which **adds missing tables without resetting
or migrating existing data**. The development `backend/dementia.db` is preserved.

The API is available at `http://localhost:8000`; interactive OpenAPI docs are at
`http://localhost:8000/docs`. A successful health response from `/api/health` looks like:

```json
{
  "status": "ok",
  "service": "Dementia AI Cognitive Gaming API",
  "version": "0.1.0",
  "database": "connected"
}
```

### LLM configuration

All LLM access is server-side. The frontend contains no API keys and cannot call the
provider directly. Prompts include only the selected game, difficulty, canonical preferred
language from the stored profile, curated familiar everyday tokens, licensed dataset
tokens, prior content keys to avoid, and JSON schema instructions — never patient names,
emails, dates of birth, addresses, conditions, diagnoses, care plans, scores or answers.

| Variable | Default | Purpose |
| --- | --- | --- |
| `LLM_PROVIDER` | `none` | `none` uses deterministic licensed-dataset fallback only; `openai` enables an OpenAI-compatible request. |
| `LLM_API_KEY` | unset | Server-side secret (`SecretStr`). Not needed for `none`. Never log or expose it. |
| `LLM_BASE_URL` | `https://api.openai.com/v1` | Base URL for any OpenAI-compatible Chat Completions endpoint. |
| `LLM_MODEL` | `gpt-4o-mini` | Model identifier sent with each request. |
| `LLM_TIMEOUT_SECONDS` | `10` | Per-request timeout. |
| `LLM_MAX_RETRIES` | `1` | Retry setting for transient failures. |

With `LLM_PROVIDER=openai`, the backend calls `POST {LLM_BASE_URL}/chat/completions`
with `Authorization: Bearer <LLM_API_KEY>`, JSON response format, `store: false`, and
strict Pydantic validation. Any missing key, timeout, transport error, invalid JSON or
schema violation falls back to deterministic content. The default offline mode is
`LLM_PROVIDER=none`.

### Phase 5 generation pipeline

1. The router resolves `preferred_language` from the authenticated profile; the client
   `language` field remains accepted for backward compatibility but is not trusted.
2. `personalization.py` builds prompt context from the game, difficulty, language and
   familiar everyday vocabulary only.
3. `llm.py` sends one structured request, retries only transient failures (429, 5xx,
   timeout/transport) at most once, and deduplicates identical recent requests for 15
   seconds.
4. `game_generation.py` passes every AI response through one QC gate: strict Pydantic
   schema, exact game/difficulty/option/answer checks, licensed-token checks, gentle
   content safety, language consistency, duplicate and near-duplicate checks, and a
   200-character limit on visible text.
5. Any rejection becomes the deterministic fallback. The response records
   `source: "llm"` or `source: "fallback"`; the frontend shows a subtle indicator.

The Phase 5 pipeline was verified for English, Spanish and French (the three
originally curated content languages). Phase 6 extends generation to all 19 registered
languages — see [Phase 6](#phase-6-multilingual-localization). English fallback vocabulary
is grounded in the vendored COCO/CLEVR metadata; other languages use short curated
everyday word lists authored in code. Unknown language values are rejected by the API,
and generation falls back safely to English. AI-generated free-text explanations and
hints are replaced with vetted localized text so one challenge never mixes languages.

## Frontend setup

```bash
cd frontend
npm install
cp .env.example .env          # Windows: Copy-Item .env.example .env
npm run dev
```

Open `http://localhost:5173`. `VITE_API_BASE_URL` defaults to
`http://localhost:8000/api`; the backend CORS origins default to the Vite dev server.

### Routes

| Route | Page | Notes |
| --- | --- | --- |
| `/login` | Sign in | Real cookie-based authentication |
| `/register` | Create account | Real patient + profile creation |
| `/dashboard` | Patient dashboard | Stats and activity from completed sessions |
| `/games` | Game catalogue | Filterable list with real best scores; Play opens the game |
| `/games/:gameId` | Playable game | Protected instructions → play → results journey |
| `/progress` | Progress tracking | Scores, skills and milestones from real sessions |
| `/profile` | Patient profile | Details, caregiver and care plan |

### Playable games

All original catalogue IDs are preserved. The five required game types plus the sixth
existing attention exercise are implemented:

| ID | Title | Gameplay |
| --- | --- | --- |
| `memory-match` | Memory Match | Turn over cards and find matching pairs; tracks attempts and matches. |
| `pattern-puzzle` | Pattern Puzzle | Identify the next item in a generated visual or numerical sequence. |
| `attention-sort` | Attention Sort | Select every item belonging to a named everyday category. |
| `word-recall` | Word Recall | Choose the related word for a familiar everyday prompt. |
| `number-trail` | Number Trail | Place numbers in ascending order; supports reset and back. |
| `story-order` | Story Order | Arrange simple everyday steps into a sensible sequence. |

Each game has instructions, difficulty selection, start/pause/resume, encouraging
feedback, score display, completion, play-again and session recording. The elapsed
clock is informational only — there is no countdown or pressure.

## API changes

Existing Phase 1–3 endpoints are unchanged except that session completion now accepts
optional gameplay metrics. All new endpoints require the existing authenticated session
cookie.

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/health`, `/api/health` | Health probe |
| `POST` | `/api/auth/register` | Register patient and profile |
| `POST` | `/api/auth/login` | Sign in |
| `POST` | `/api/auth/logout` | Sign out |
| `GET` | `/api/auth/me` | Current user and profile |
| `GET`, `PATCH` | `/api/profile` | Patient profile |
| `POST` | `/api/sessions` | Start a real game session |
| `PATCH` | `/api/sessions/{id}/complete` | Complete with `score` + `duration_seconds`, or with `metrics` so the backend computes the authoritative score |
| `GET` | `/api/sessions` | Current patient's sessions |
| `GET` | `/api/sessions/{id}` | One owned session |
| `GET` | `/api/dashboard/summary` | Real dashboard statistics |
| `GET` | `/api/progress/summary?range=week\|month\|3 months` | Real progress data |
| `POST` | `/api/games/challenges` | Generate one validated challenge for the patient's game/difficulty request |
| `GET` | `/api/games/recommendations` | Gentle per-game difficulty suggestions from the patient's real sessions |
| `GET` | `/api/languages` | Registered languages: code, English/native names, direction, script, support level (public) |
| `POST` | `/api/nlp/identify` | Evidence-based language identification + normalization (authenticated, no LLM) |
| `POST` | `/api/nlp/validate` | Language-aware text/vocabulary validation (authenticated, no LLM) |

### Challenge request/response shape

```json
{
  "game_type": "memory-match",
  "difficulty": "easy",
  "language": "English",
  "avoid": ["previous-content-key"]
}
```

```json
{
  "game_type": "memory-match",
  "difficulty": "easy",
  "title": "Memory Match",
  "instructions": "Turn over two cards at a time and find the matching pairs.",
  "content": {
    "cards": [],
    "explanation": "The two matching cards belong to the same pair."
  },
  "source": "fallback",
  "content_key": "stable-non-identifying-key"
}
```

`source` is `llm` only when the configured provider returned validated content;
otherwise it is `fallback`. `avoid` keys are used to re-seed deterministic generation
so repeated play does not keep showing the same challenge.

### Metric-aware completion

```json
{
  "score": 890,
  "duration_seconds": 145,
  "metrics": {
    "attempts": 5,
    "correct": 4,
    "incorrect": 1,
    "completed": true,
    "hint_used": false
  },
  "content_key": "stable-non-identifying-key"
}
```

When `metrics` is present, the backend validates it, computes the score, stores the
metrics, and returns the authoritative score. Legacy score-only callers continue to
work. Every query remains scoped to `GameSession.user_id == current_user.id`.

## Database changes

The existing `users`, `patient_profiles`, `auth_sessions` and `game_sessions` tables are
unchanged. Phase 4 adds an **additive** table:

- `game_session_metrics`: `session_id` (primary/foreign key to `game_sessions`),
  `attempts`, `correct`, `incorrect`, `hint_used`, `completed`, `content_key`, `details`.

There is no database reset, destructive migration or fabricated/sample patient data.
Dashboard and progress statistics continue to read only completed sessions belonging
to the authenticated patient.

## Scoring and difficulty

- Accuracy: `correct / max(1, correct + incorrect)`, worth up to 800 points.
- Completion: 200 points when the challenge is finished.
- Time: a gentle bonus starts at 50 and loses 1 point for each 30 seconds beyond that
  game's comfortable completion time (300–720 seconds).
- Total is clamped to 0–1000 and computed authoritatively on the backend when metrics
  are supplied. The frontend's displayed value is a local estimate until the save
  response replaces it with the stored score.
- Recommendations consider only the patient's five most recent completed sessions per
  game. Accuracy of at least 85% within the target time steps difficulty up one level;
  accuracy below 55% steps down one level; otherwise it stays unchanged.

These are gameplay adjustments only. They are **not** clinical assessments and make no
dementia-severity, diagnostic or therapeutic claims.

## Phase 6: multilingual localization

Phase 6 is an **additive extension**. It preserves all six game IDs, the auth/session/
progress APIs, scoring, the deterministic fallback, and the existing visual design. No
database migration was needed: the preferred language continues to be stored in the
existing `patient_profiles.preferred_language VARCHAR(50)` column.

### Registered languages (support matrix)

Nineteen languages are registered. `support_level` is truthful metadata, not a marketing
claim: **`curated`** means the content pack is the original, reviewed Phase 5 vocabulary;
**`partial`** means project-authored content/translations that are usable but have not
received the same review. All 19 are selectable and generate safe, playable content. Native
names render in their own script; `ur` and `ar` use right-to-left layout.

| Code | English name | Native name | Script | Direction | Content level |
| --- | --- | --- | --- | --- | --- |
| `en` | English | English | Latin | LTR | curated |
| `hi` | Hindi | हिन्दी | Devanagari | LTR | partial |
| `kn` | Kannada | ಕನ್ನಡ | Kannada | LTR | partial |
| `te` | Telugu | తెలుగు | Telugu | LTR | partial |
| `ta` | Tamil | தமிழ் | Tamil | LTR | partial |
| `ml` | Malayalam | മലയാളം | Malayalam | LTR | partial |
| `bn` | Bengali | বাংলা | Bengali | LTR | partial |
| `mr` | Marathi | मराठी | Devanagari | LTR | partial |
| `gu` | Gujarati | ગુજરાતી | Gujarati | LTR | partial |
| `pa` | Punjabi | ਪੰਜਾਬੀ | Gurmukhi | LTR | partial |
| `ur` | Urdu | اردو | Arabic | **RTL** | partial |
| `or` | Odia | ଓଡ଼ିଆ | Odia | LTR | partial |
| `es` | Spanish | Español | Latin | LTR | curated |
| `fr` | French | Français | Latin | LTR | curated |
| `de` | German | Deutsch | Latin | LTR | partial |
| `pt` | Portuguese | Português | Latin | LTR | partial |
| `ar` | Arabic | العربية | Arabic | **RTL** | partial |
| `zh` | Chinese | 中文 | Han | LTR | partial |
| `ja` | Japanese | 日本語 | Kana | LTR | partial |

`GET /api/languages` returns this registry at runtime. The frontend registry mirrors the
same 19 codes. Translation coverage and per-game content are described honestly here:
`en` has complete UI key coverage; other locales fall back to English key-by-key wherever
a reviewed translation is missing (see [Fallback and mixed-language behaviour](#fallback-and-mixed-language-behaviour)).
Do not interpret "selectable" as "professionally translated" for the partial languages.

### Architecture

- **Single source of truth (backend):** `app/services/language_registry.py` defines codes,
  English and native names, script, direction, aliases and support level. Aliases include
  codes (`hi`), locale forms (`en-GB`), English names (`German`) and native names
  (`हिन्दी`), so older stored values remain valid. `app/services/language.py` builds a
  `LanguagePack` per language; unknown values resolve safely to English.
- **Provider-independent NLP:** `app/services/nlp.py` is pure Python standard library.
  It performs Unicode NFC/compatibility normalization, strips hidden zero-width/bidi
  controls, script-aware tokenization (including CJK longest-match segmentation),
  script/marker-based language identification with calibrated confidence, optional
  vocabulary validation, careful language-specific synonyms, and native-digit rendering.
  A saved language preference is only a *weak prior* — it never overrides strong script
  evidence, and short text is deliberately capped in confidence. Arbitrary input is never
  simply labelled as the selected language.
- **Content packs:** `app/services/localized_content.py` holds short, project-authored
  everyday vocabularies, simple sentences, titles, instructions, explanations and word
  pairs for the added languages. English uses the licensed COCO/CLEVR tokens.
- **Generalized safety/QC:** `content_safety.py` now validates gentle-content and
  language consistency for every registered language (not just English/Spanish/French),
  including rejecting hidden bidi controls and cross-script mixing.
- **Optional NLP endpoints:** `/api/nlp/identify` and `/api/nlp/validate` expose the local
  NLP service for tests and future clients. They require the existing auth cookie and
  never call an LLM.
- **Frontend i18n:** `src/i18n/` holds a typed, dependency-free locale registry,
  translation catalogues, a `LocaleProvider`/hook, and `Intl`-based formatting. The active
  locale drives `document.documentElement.lang`/`dir`, native-script pickers in
  registration/profile/settings, and RTL-safe styling. Game content from the backend is
  displayed as-is; only the surrounding interface and feedback are localized.

### Dependencies

No new runtime or npm dependencies were introduced by Phase 6. The NLP layer uses only
the Python standard library (`unicodedata`, `re`, `dataclasses`); the frontend i18n layer
uses built-in browser `Intl` APIs. An LLM API key is **not** required: the default
`LLM_PROVIDER=none` path is fully functional and verified.

### Fallback and mixed-language behaviour

- If a language code is unknown or a profile value is unrecognized, the backend resolves
  to English and API validation rejects genuinely unsupported values (HTTP 422).
- If a UI translation key is missing in the active locale, the frontend explicitly falls
  back to the English string. Missing keys never render as blank or as raw key names.
- Generated challenge text is confined to a single language: AI free-text is replaced by
  vetted localized strings, and content that mixes scripts/languages is rejected by QC.
  Deterministic fallback content is seeded from a hash of game, difficulty, canonical
  language and avoided keys, so it is stable and repeatable.
- Fallback challenges always carry `source: "fallback"` and the UI labels them as
  **Standard content**. They are never described as AI-generated.

### Adding a language

1. Add a `LanguageDefinition` to `LANGUAGE_REGISTRY` in
   `backend/app/services/language_registry.py` (code, English label, native name, script,
   direction, aliases, honest `support_level`).
2. Add a curated content block to `backend/app/services/localized_content.py` (vocabulary
   groups, colours/shapes/materials/sizes, game titles, instructions, explanations, word
   pairs, story templates). Add optional marker vocabulary/synonyms in
   `backend/app/services/nlp.py` if the script is shared with another language.
3. Mirror the code, native name and direction in the frontend `src/i18n` registry and add
   a translation catalogue (English fallback covers any missing keys).
4. Extend the backend and frontend tests, then run the full suites and update the support
   matrix above. Only raise `support_level` to `curated` after real review and testing.

### Phase 6 limitations

- The 16 `partial` languages use project-authored translations/vocabularies and have not
  had professional linguistic review; treat them as usable, not authoritative.
- Language identification is heuristic (script + small marker vocabulary), not a trained
  model. It is deliberately conservative on short input and cannot reliably distinguish
  very closely related languages without distinctive characters or markers.
- Curated synonym sets are intentionally small and language-specific; they are not a
  thesaurus. Answers are compared with Unicode normalization plus these curated variants.
- No live LLM success is claimed: no genuine provider key is configured in this workspace,
  so only `LLM_PROVIDER=none` (deterministic fallback) is verified end to end.

## Dataset provenance

Only small licensed metadata files are vendored; no dataset images are included.

- `datasets/coco_categories.json`: COCO panoptic **thing** categories filtered from the
  official `panoptic_coco_categories.json`. COCO annotations and website are
  **CC BY 4.0**; attribution: COCO Consortium.
- `datasets/clevr_properties.json`: CLEVR shape, color, material and size vocabulary
  copied from the official `properties.json`. CLEVR data is **CC BY 4.0**; attribution:
  Johnson et al., CVPR 2017.

Exact source URLs, license statements, extraction date and attribution text are in
[`documentation/DATA_PROVENANCE.md`](documentation/DATA_PROVENANCE.md). These labels are
combined with LLM output to form memory pairs, attention targets, pattern tokens,
word-association prompts and ordering activities. Phase 5 added small authored
Spanish/French everyday word lists, and Phase 6 adds project-authored vocabularies for the
remaining registered languages in `backend/app/services/localized_content.py` plus the
language metadata in `language_registry.py`. All of these are project-authored, not copied
from a dataset or translation service, and are documented in the same provenance file.

## Accessibility

The existing soft blue/mint/white design, typography, sidebar, navigation and responsive
layout are preserved. Gameplay adds large readable text and touch targets, clear
instruction/play/results hierarchy, keyboard-operable controls, `aria-live` status
messages, visible focus contrast, `prefers-reduced-motion` support, minimal distractions,
no flashing effects, and untimed informational clocks with pause/resume.

## Tests and checks

The Phase 7 verification run completed with:

- Backend: **145 passed** (`pytest -q`)
- Frontend: **100 passed across 12 test files** (`npm test -- --run`), `npm run lint` clean,
  and `npm run build` successful (`tsc -b && vite build`)
- Real-browser Chrome/CDP workflow: **58/58 checks passed** (auth, all six games,
  localization/RTL, NLP, progress, mobile layout, logout/deep link). No uncaught exceptions;
  expected 401/422 probe logs are excluded from the console-error check.

From `backend/`:

```powershell
.\.venv\Scripts\python -m pytest -q
```

From `frontend/`:

```bash
npm test
npm run build
npm run lint
```

Backend tests cover generation for all six games, strict content validation, repeat and
near-duplicate avoidance, deterministic fallback, mocked LLM success/failure, rate limits,
timeouts, retries, deduplication, privacy-safe prompts, localized content, endpoint
authentication, metric-aware completion and authoritative scoring, legacy completion,
difficulty recommendations, and patient isolation. Phase 6 backend tests additionally
cover the 19-language registry, alias/native-name resolution, Unicode normalization and
tokenization, evidence-based identification, language-aware validation, hidden bidi
controls, curated synonyms, native-digit rendering, the metadata/NLP endpoints, and safe
localized challenge generation for every registered language across all six games.

Frontend tests cover API payloads, all answer validators (including Unicode normalization
and curated equivalents), scoring, pause/resume, completion, each playable game,
AI/fallback indicators, localized explanations, loading/error states, large touch targets,
route resolution, and the build target. Phase 6 frontend tests additionally cover locale
registry count/native names/RTL flags, language pickers and preference persistence,
`document.lang`/`dir` synchronization, translation key completeness/fallback, and key
game-chrome translations.

## Phase 7: final integration, QA and deployment

### Additive changes made in this phase

- Backend: an opt-in `ENVIRONMENT=production` guard rejects placeholder secrets, insecure
  cookies and wildcard CORS at startup; SQLite now enables `PRAGMA foreign_keys=ON`; expired
  auth-session rows are pruned on new session creation; the LLM temperature knob is real
  and documented; the unused `httpx2` dependency was removed.
- Frontend: the results screen only says a result was saved when persistence succeeded; a
  language override cannot leak between patients; a protected-route deep link is honoured
  after login; stale login errors clear while typing; switching the progress range clears
  old numbers; duplicate recommendation requests were removed; an inert "Keep me signed
  in" control was removed; comfort-toggle copy is now honest; small buttons and the
  sign-out control meet a 44 px touch target; health/error announcement guards were added.
- Operations: `backend/.env.production.example`, `frontend/.env.production.example`,
  `documentation/DEPLOYMENT.md` and untested nginx/Docker/compose templates.

No game ID, scoring rule, auth/session API, database record or language was removed or
changed, and the database was never reset.

### Deployment preparation

See [`documentation/DEPLOYMENT.md`](documentation/DEPLOYMENT.md) for secure configuration,
production startup, health-probe verification, CORS guidance, static-asset/SPA serving,
database backup and restore, and SQLite migration options. Nothing was deployed to paid
hosting.

### Demonstration checklist

1. Start backend and frontend locally (commands above); confirm `/api/health` is `ok`.
2. Register a test patient and select **Hindi** or **Kannada** in the language picker.
3. Log in; confirm the dashboard shows that patient's name, counts and goal.
4. Open Profile and Settings; change the preferred language and confirm it persists after
   refresh and after logout/login.
5. Open each of the six games (Memory Match, Pattern Puzzle, Attention Sort, Word Recall,
   Number Trail, Story Order): read instructions, pick a difficulty, play a correct and an
   incorrect answer, use pause/resume, finish, review the score and replay.
6. Point out the **Standard content / fallback** label — no live LLM key is configured.
7. Try the NLP identifier/validator with a valid and an invalid Unicode request.
8. Open Progress and check the Week/Month/3-month summaries and completed-session counts.
9. Change to **Arabic** or **Urdu** to show RTL layout, then back to English to show fallback.
10. Log out and verify a protected route redirects to login; log back in and verify the
    profile and language return.

### Concise architecture explanation (college review)

The system has two parts. The **frontend** is a React + TypeScript single-page app built
with Vite and Tailwind. React Router exposes public login/register pages and a protected
layout (dashboard, games, progress, profile, settings). It never stores tokens in browser
storage: the FastAPI session is an HttpOnly cookie sent with `credentials: 'include'`.
Localization is a registry of 19 locales with native-script names, RTL flags for Arabic and
Urdu, and per-key English fallback; all preferences come from the authenticated API.

The **backend** is a FastAPI service. Routers validate typed request schemas; dependencies
resolve the current user from a hashed session cookie and scope every query to that user.
SQLAlchemy models map to a local SQLite file; startup only adds missing tables. Game content
is generated through a provider-independent pipeline with strict content-safety checks, so
an optional LLM can be swapped in or removed without changing gameplay. When no provider is
configured (the verified setup), deterministic licensed fallback content is used and is
always labelled as such. Scoring and progress are computed server-side from completed
sessions. The same authentication, authorization and language services support both the UI
and the automated tests, which is why the test suites exercise real application code.

### Verification summary

- Backend: **145 passed** (`pytest -q`).
- Frontend: **100 passed across 12 test files**, `npm run lint` clean, `npm run build`
  successful (`tsc -b && vite build`).
- Real-browser workflow: **58/58 checks passed**; results are recorded in the
  [final Phase 7 report](documentation/PHASE7_FINAL_REPORT.md) and in the QA harness output.

## Current limitations

- No live LLM API key is configured in this workspace. The default `LLM_PROVIDER=none`
  and its deterministic fallback are verified; a real provider call requires setting
  `LLM_PROVIDER=openai` and `LLM_API_KEY` in the backend environment.
- The vendored datasets are **metadata only** (labels and properties), not images.
- Difficulty adaptation is a simple, predictable gameplay heuristic, not a clinical
  measure.
- Cookie settings in `.env.example` are development defaults. Setting
  `ENVIRONMENT=production` now enforces a non-placeholder secret, `COOKIE_SECURE=true` and
  non-wildcard CORS at startup; HTTPS/operational review is still required.
- The dedupe cache and near-duplicate history are process-local; restarting the backend
  clears them. Durable cross-device dedupe would require a shared store.
- English, Spanish and French use the most-reviewed content; the other 16 registered
  languages use project-authored translations/vocabulary intended for gentle
  familiar-content practice, not linguistic assessment. UI keys missing in a partial
  locale fall back to English. See the [support matrix](#registered-languages-support-matrix).
- Phase 6 language identification is a conservative stdlib heuristic, not a trained model;
  closely related languages may be ambiguous on short input. See
  [Phase 6 limitations](#phase-6-limitations).
- Live AI verification remains pending until a genuine backend API key is configured.
  All verified generation uses the deterministic `fallback` path (labelled **Standard
  content** in the UI), never an AI-generated claim.
- The `deployment/` nginx/Docker/compose files are templates and were **not executed** in
  this workspace; no paid hosting was provisioned. SQLite is single-writer, so scale-out
  needs a database migration first (see the deployment guide).
- Application-level rate limiting on auth endpoints was not added; use a reverse-proxy or
  platform-level limit in production. TypeScript `strict` mode remains disabled because
  enabling it would change a currently passing build; both are documented hardening items.
