/** Shared types for the per-game command adapters. */
import type { TranslationKey, TranslationValues } from '../../i18n'

export type CommandTranslate = (key: TranslationKey, values?: TranslationValues) => string
